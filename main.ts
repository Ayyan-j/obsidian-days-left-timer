import { App, Editor, MarkdownView, Modal, Notice, Plugin, PluginSettingTab, Setting } from 'obsidian';

// 1. INTERFACES
interface Timer {
    id: string;
    name: string;
    targetDate: string;
    startDate: string;
    backgroundImageUrl: string;
    displayUnit: 'days' | 'weeks' | 'months'; 
}

interface MyPluginSettings {
    timers: Timer[];
    showPassedDaysText: boolean;
    showPercentage: boolean;
    remainingColor: string;
    passedColor: string;
}

const DEFAULT_SETTINGS: MyPluginSettings = {
    timers: [ 
        { 
            id: 'timer-1', 
            name: 'Main Countdown', 
            targetDate: '2026-07-29', 
            startDate: '2025-11-11',
            backgroundImageUrl: '',
            displayUnit: 'days' 
        }
    ],
    showPassedDaysText: true,
    showPercentage: true,
    remainingColor: '#d93f3f', // Default Red
    passedColor: '#555555'     // Default Gray
};

// 2. MAIN PLUGIN CLASS
export default class MyPlugin extends Plugin {
    settings: MyPluginSettings;
    private timerDisplayEl: HTMLElement | null = null;

    async onload() {
        await this.loadSettings();

        // --- A. STATUS BAR TIMER ---
        if (!this.timerDisplayEl) {
            this.timerDisplayEl = this.addStatusBarItem();
        }
        
        // Initial update
        this.updateStatusBar();

        // Update every minute
        this.registerInterval(window.setInterval(() => this.updateStatusBar(), 60000)); 

        // --- B. CODE BLOCK CALENDAR ---
        this.registerMarkdownCodeBlockProcessor('days-left-calendar', (source, el, ctx) => {
            const requestedIndex = parseInt(source.trim());
            const timerIndex = isNaN(requestedIndex) ? 0 : requestedIndex;

            if (!this.settings.timers || this.settings.timers.length === 0) {
                el.createEl('p', { text: "No Timers Defined." });
                return;
            }

            // Validate index
            if (!this.settings.timers[timerIndex]) {
                el.createEl('h3', { text: `Error: Timer #${timerIndex} not found.` });
                return;
            }

            const timer = this.settings.timers[timerIndex];
            
            if (!timer.startDate || !timer.targetDate) {
                el.createEl('p', { text: `Timer "${timer.name}" is missing dates.` });
                return;
            }

            const startDate = new Date(timer.startDate);
            const targetDate = new Date(timer.targetDate);
            const now = new Date();
            const msInDay = 1000 * 60 * 60 * 24;

            const totalDurationDays = Math.ceil((targetDate.getTime() - startDate.getTime()) / msInDay);
            const daysPassed = Math.floor((now.getTime() - startDate.getTime()) / msInDay);
            const daysLeft = Math.ceil((targetDate.getTime() - now.getTime()) / msInDay);

            // Calculate Percentage
            let percentageText = "";
            if (this.settings.showPercentage) {
                const percentLeft = Math.max(0, Math.round((daysLeft / totalDurationDays) * 100));
                percentageText = ` (${percentLeft}%)`;
            }

            el.empty();
            
            // --- DRAW CONTAINER ---
            const calendarContainer = el.createDiv({ cls: 'days-left-calendar-container' });
            
            // Apply Background Image if set
            if (timer.backgroundImageUrl) {
                calendarContainer.style.backgroundImage = `url('${timer.backgroundImageUrl}')`;
                calendarContainer.style.backgroundSize = 'cover';
                calendarContainer.style.backgroundPosition = 'center';
                calendarContainer.style.color = '#fff';
                calendarContainer.style.textShadow = '0 0 5px rgba(0,0,0,0.8)';
            }

            // 1. Header Container
            const headerContainer = calendarContainer.createDiv();
            headerContainer.createEl('h3', { text: `${timer.name}` });
            
            let subText = `Remaining: ${daysLeft} days${percentageText}`;
            if (this.settings.showPassedDaysText) {
                subText += ` | Passed: ${daysPassed} days`;
            }
            headerContainer.createEl('p', { text: subText });

            // 2. Dots Container
            const dotsContainer = calendarContainer.createDiv({ cls: 'days-left-dots-container' });

            for (let i = 0; i < totalDurationDays; i++) {
                const dot = dotsContainer.createSpan();
                dot.addClass('day-dot');
                
                // Apply Custom Colors
                if (i < daysPassed) {
                    dot.addClass('passed'); 
                    dot.style.backgroundColor = this.settings.passedColor; 
                    dot.style.opacity = "1";
                } else {
                    dot.style.backgroundColor = this.settings.remainingColor; 
                }

                if (i > daysPassed + daysLeft) {
                    break; 
                }
            }
        });

        // --- C. SETTINGS TAB ---
        this.addSettingTab(new DaysLeftTimerSettingTab(this.app, this));
    }

    // --- HELPER: Update Status Bar without Reloading Plugin ---
    updateStatusBar() {
        if (!this.timerDisplayEl) return;

        if (!this.settings.timers || this.settings.timers.length === 0) {
            this.timerDisplayEl.setText("No timer set");
            return;
        }
        
        const outputParts = this.settings.timers.map(timer => {
            if (!timer.targetDate) return `${timer.name}: N/A`;
            const targetDate = new Date(timer.targetDate);
            const now = new Date();
            const differenceInMs = targetDate.getTime() - now.getTime();
            const msInDay = 1000 * 60 * 60 * 24;
            const daysLeft = Math.ceil(differenceInMs / msInDay);
            return `${timer.name}: ${daysLeft}d`;
        });

        this.timerDisplayEl.setText(`⌛ ${outputParts.join(' | ')}`);
    }

    onunload() {}

    async loadSettings() {
        this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    }

    async saveSettings() {
        await this.saveData(this.settings);
    }
}

// 3. SETTINGS TAB CLASS
class DaysLeftTimerSettingTab extends PluginSettingTab {
    plugin: MyPlugin;

    constructor(app: App, plugin: MyPlugin) {
        super(app, plugin);
        this.plugin = plugin;
    }

    display(): void {
        const {containerEl} = this;
        containerEl.empty();
        containerEl.createEl('h2', {text: 'Days Left Timer Settings'});
        
        // --- GLOBAL VISUAL SETTINGS ---
        containerEl.createEl('h3', { text: 'Visual Appearance' });

        new Setting(containerEl)
            .setName('Remaining Days Color')
            .addColorPicker(color => color
                .setValue(this.plugin.settings.remainingColor)
                .onChange(async (value) => {
                    this.plugin.settings.remainingColor = value;
                    await this.plugin.saveSettings();
                }));

        new Setting(containerEl)
            .setName('Passed Days Color')
            .addColorPicker(color => color
                .setValue(this.plugin.settings.passedColor)
                .onChange(async (value) => {
                    this.plugin.settings.passedColor = value;
                    await this.plugin.saveSettings();
                }));

        new Setting(containerEl)
            .setName('Show "Passed Days" Text')
            .addToggle(toggle => toggle
                .setValue(this.plugin.settings.showPassedDaysText)
                .onChange(async (value) => {
                    this.plugin.settings.showPassedDaysText = value;
                    await this.plugin.saveSettings();
                }));

        new Setting(containerEl)
            .setName('Show Percentage (%)')
            .addToggle(toggle => toggle
                .setValue(this.plugin.settings.showPercentage)
                .onChange(async (value) => {
                    this.plugin.settings.showPercentage = value;
                    await this.plugin.saveSettings();
                }));

        containerEl.createEl('hr');

        // --- LIST TIMERS ---
        if (!this.plugin.settings.timers || this.plugin.settings.timers.length === 0) {
             new Setting(containerEl)
                .setName("No timers found")
                .setDesc("Please add a timer below.");
        } else {
            this.plugin.settings.timers.forEach((timer, index) => {
                containerEl.createEl('h3', { text: `Timer #${index + 1}: ${timer.name}` });

                new Setting(containerEl)
                    .setName("Timer Name")
                    .addText(text => text
                        .setValue(timer.name)
                        .onChange(async (value) => {
                            timer.name = value;
                            await this.plugin.saveSettings();
                            this.plugin.updateStatusBar();
                        }));

                new Setting(containerEl)
                    .setName('Target Date')
                    .addText(text => text
                        .setPlaceholder('YYYY-MM-DD')
                        .setValue(timer.targetDate)
                        .onChange(async (value) => {
                            timer.targetDate = value;
                            await this.plugin.saveSettings();
                            this.plugin.updateStatusBar();
                        }));
                
                new Setting(containerEl)
                    .setName('Start Date')
                    .addText(text => text
                        .setPlaceholder('YYYY-MM-DD')
                        .setValue(timer.startDate)
                        .onChange(async (value) => {
                            timer.startDate = value;
                            await this.plugin.saveSettings();
                            this.plugin.updateStatusBar();
                        }));

                new Setting(containerEl)
                    .setName('Background Image URL')
                    .addText(text => text
                        .setPlaceholder('https://...')
                        .setValue(timer.backgroundImageUrl)
                        .onChange(async (value) => {
                            timer.backgroundImageUrl = value;
                            await this.plugin.saveSettings();
                        }));

                new Setting(containerEl)
                    .setName("Delete Timer")
                    .addButton(button => button
                        .setButtonText("Delete")
                        .setClass("mod-warning") 
                        .onClick(async () => {
                            this.plugin.settings.timers.splice(index, 1);
                            await this.plugin.saveSettings();
                            this.plugin.updateStatusBar();
                            this.display();
                        }));
            });
        }

        // --- ADD NEW TIMER BUTTON ---
        containerEl.createEl('hr');
        new Setting(containerEl)
            .setName("Add New Timer")
            .addButton(button => button
                .setButtonText("➕ Add Timer")
                .setCta()
                .onClick(async () => {
                    const newId = `timer-${Date.now()}`;
                    this.plugin.settings.timers.push({
                        id: newId,
                        name: 'New Timer',
                        targetDate: '2026-12-31',
                        startDate: new Date().toISOString().split('T')[0],
                        backgroundImageUrl: '',
                        displayUnit: 'days',
                    });
                    await this.plugin.saveSettings();
                    this.plugin.updateStatusBar();
                    this.display();
                }));
    }
}