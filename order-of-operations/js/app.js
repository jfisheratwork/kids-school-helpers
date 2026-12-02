/**
 * Application Bootstrap & Interactive/Worksheet Tab Controller
 * for Order of Operations (PEMDAS / GEMS) & Exponents.
 */

import { initPemdasSolver } from './solver-ui.js';
import { initPemdasGuide, renderPemdasGuide } from './guide.js';
import { initPemdasWorksheetGenerator } from './worksheet-generator.js';

function switchWorkspaceTab(activateWorksheet, tabInteractiveEl, tabWorksheetEl, viewInteractiveEl, viewWorksheetEl) {
    const activeTabClasses = 'px-4 py-2 rounded-md bg-indigo-50 text-indigo-700 font-medium border border-indigo-500 transition';
    const inactiveTabClasses = 'px-4 py-2 rounded-md bg-white text-gray-500 border border-transparent font-medium hover:bg-gray-50 hover:text-gray-700 transition';

    if (activateWorksheet) {
        tabWorksheetEl.className = activeTabClasses;
        tabInteractiveEl.className = inactiveTabClasses;
        viewWorksheetEl.classList.remove('hidden');
        viewWorksheetEl.inert = false;
        viewInteractiveEl.classList.add('hidden');
        viewInteractiveEl.inert = true;
    } else {
        tabInteractiveEl.className = activeTabClasses;
        tabWorksheetEl.className = inactiveTabClasses;
        viewInteractiveEl.classList.remove('hidden');
        viewInteractiveEl.inert = false;
        viewWorksheetEl.classList.add('hidden');
        viewWorksheetEl.inert = true;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const tabInteractiveEl = document.getElementById('tab-interactive');
    const tabWorksheetEl = document.getElementById('tab-worksheet');
    const viewInteractiveEl = document.getElementById('interactive-workspace');
    const viewWorksheetEl = document.getElementById('worksheet-workspace');

    if (viewWorksheetEl) {
        viewWorksheetEl.inert = true;
    }

    if (tabInteractiveEl && tabWorksheetEl && viewInteractiveEl && viewWorksheetEl) {
        tabInteractiveEl.addEventListener('click', () => {
            switchWorkspaceTab(false, tabInteractiveEl, tabWorksheetEl, viewInteractiveEl, viewWorksheetEl);
        });
        tabWorksheetEl.addEventListener('click', () => {
            switchWorkspaceTab(true, tabInteractiveEl, tabWorksheetEl, viewInteractiveEl, viewWorksheetEl);
        });
    }

    const wsModeSelectEl = document.getElementById('ws-mode');
    if (wsModeSelectEl) {
        wsModeSelectEl.addEventListener('change', (changeEvent) => {
            renderPemdasGuide(changeEvent.target.value);
        });
    }

    initPemdasGuide();
    initPemdasSolver();
    initPemdasWorksheetGenerator();
});
