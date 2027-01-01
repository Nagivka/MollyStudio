


/** App-facing controller methods; document serialization lives in core. */
export default class SessionController {
    setupAutosave() {
        const interval = this.settingsManager?.get('autosaveInterval') || 0;
        // Unrelated settings also call this. Restarting the countdown every time
        // would postpone the next recovery copy indefinitely.
        if (this.autosaveTimer && this.autosaveInterval === interval) return;
        this.autosaveInterval = interval;
        if (this.autosaveTimer) {
            clearInterval(this.autosaveTimer);
            this.autosaveTimer = null;
        }
        if (interval > 0) {
            this.autosaveTimer = setInterval(() => {
                if (this.activeProjectId) {
                    this.saveProjectState();
                    void this.projectManager?.performAutosave().then(saved => {
                        if (saved) this.showToast('Черновик сохранён', 'cloud_done', 1500);
                    });
                }
            }, interval * 60 * 1000);
        }
    }
}
