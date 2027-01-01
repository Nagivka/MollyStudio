import test from 'node:test';
import assert from 'node:assert/strict';
import {indexResource,searchResources} from '../../src/renderer/js/core/ResourceSearch.mjs';

test('Vanilla resource names support Cyrillic transliteration, alias, typo and exact ID',()=>{
    const list=[indexResource({name:'Крипер',en:'Creeper',id:'entity_render:creeper',minecraftId:'creeper'})];
    for(const term of ['kriper','крипак','крипр','minecraft:creeper'])assert.deepEqual(searchResources(list,term),list);
    assert.deepEqual(searchResources(list,'minecraft:creep'),[]);
});
