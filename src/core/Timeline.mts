export type Timing = {
    frameTrack?: number;
    frameTicks?: number;
    frameGap?: number;
    frameOrder?: number;
};

export function validateTiming(item: Timing) {
    const check = (value: number | undefined, min: number, max: number) =>
        value === undefined || (Number.isInteger(value) && value >= min && value <= max);
    if (!check(item.frameTicks, 1, 1200)) throw RangeError('Некорректная длительность кадра');
    if (!check(item.frameTrack, 1, 32) || !check(item.frameGap, 0, 1200) ||
        !check(item.frameOrder, 0, 511)) throw RangeError('Некорректная дорожка анимации');
}

export function buildTimeline<T extends Timing>(layers: readonly T[]) {
    const tracks = new Map<number, T[]>();
    for (const layer of layers) {
        validateTiming(layer);
        const id = layer.frameTrack ?? 1;
        const items = tracks.get(id) ?? [];
        items.push(layer);
        tracks.set(id, items);
    }
    const starts = new Map<T, number>();
    const events = new Map<number, Map<number, T | null>>();
    function change(time: number, track: number, layer: T | null) {
        const row = events.get(time) ?? new Map<number, T | null>();
        row.set(track, layer);
        events.set(time, row);
    }
    const ids = [...tracks.keys()].sort((a,b) => a-b);
    let duration = 0;
    for (const id of ids) {
        let time = 0;
        const items = tracks.get(id)!;
        // Unordered legacy frames keep the layer stack order.
        items.sort((a,b) => (a.frameOrder ?? 512) - (b.frameOrder ?? 512));
        for (const item of items) {
            if (item.frameGap) {
                change(time, id, null);
                time += item.frameGap;
            }
            starts.set(item, time);
            change(time, id, item);
            time += item.frameTicks ?? 2;
        }
        duration = Math.max(time, duration);
    }
    // Hold each track's final frame through the longest track. Only emit
    // boundaries where a frame changes, never one bitmap per tick.
    const times = [...events.keys()].sort((a,b) => a-b);
    const active = new Map<number, T>();
    const frames = times.map((start, index) => {
        for (const [id, layer] of events.get(start)!) {
            if (layer === null) active.delete(id);
            else active.set(id, layer);
        }
        const stack = ids.flatMap(id => active.has(id) ? [active.get(id)!] : []);
        return {start, ticks:(times[index+1] ?? duration) - start, stack};
    });
    return {tracks, ids, starts, duration, frames};
}
