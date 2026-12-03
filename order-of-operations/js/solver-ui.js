/**
 * Interactive Solver UI Controller for Order of Operations (PEMDAS / GEMS) & Exponents.
 * Implements Approved UI Option B: Unified "Funnel-Rows-ARE-Steps" Stack + Top GEMS L->R Pill Bar.
 */

// KaTeX v0.16.10 Release Notes: https://github.com/KaTeX/KaTeX/releases/tag/v0.16.10
// Role: Typesets centered funnel expression rows and inline sub-expression badges safely.
import { MathRenderer } from '../../shared/js/renderer.js';

// MDN View Transitions API: https://developer.mozilla.org/en-US/docs/Web/API/View_Transitions_API
// Role: Smoothly transitions funnel rows as each step collapses into the next narrowed expression.
import { ViewTransitions } from '../../shared/js/view-transitions.js';

import {
    generatePemdasProblem,
    parseCustomPemdasProblem,
    validatePemdasStepInput,
    validatePemdasFinalInput
} from './generator.js';
import { attachPemdasHintListener, hidePemdasVisualExplanation } from './hints-player.js';
import { renderPemdasGuide } from './guide.js';

let activeProblem = null;
let currentStepIdx = 0;

/**
 * Bootstraps event listeners and loads the initial Order of Operations problem.
 */
export function initPemdasSolver() {
    const generateBtnEl = document.getElementById('btn-generate-pemdas');
    if (generateBtnEl) {
        generateBtnEl.addEventListener('click', startGeneratedProblem);
    }

    const customBtnEl = document.getElementById('btn-custom-pemdas');
    const customInputEl = document.getElementById('custom-pemdas-input');
    if (customBtnEl) {
        customBtnEl.addEventListener('click', handleCustomProblemSubmit);
    }
    if (customInputEl) {
        customInputEl.addEventListener('keydown', (keyEvent) => {
            if (keyEvent.key === 'Enter') {
                handleCustomProblemSubmit();
            }
        });
    }

    const modeSelectEl = document.getElementById('config-mode');
    if (modeSelectEl) {
        modeSelectEl.addEventListener('change', (changeEvent) => {
            renderPemdasGuide(changeEvent.target.value);
            startGeneratedProblem();
        });
    }

    const negCheckboxEl = document.getElementById('config-negatives');
    if (negCheckboxEl) {
        negCheckboxEl.addEventListener('change', startGeneratedProblem);
    }

    const stepInputEl = document.getElementById('pemdas-step-input');
    const finalInputEl = document.getElementById('pemdas-final-input');
    if (stepInputEl) {
        stepInputEl.addEventListener('keydown', handleStepKeydown);
    }
    if (finalInputEl) {
        finalInputEl.addEventListener('keydown', handleFinalKeydown);
    }
    if (stepInputEl || finalInputEl) {
        attachPemdasHintListener(
            stepInputEl,
            finalInputEl,
            () => activeProblem,
            () => currentStepIdx,
            commitStepFromHint
        );
    }

    startGeneratedProblem();
}

function startGeneratedProblem() {
    const modeSelectEl = document.getElementById('config-mode');
    const negCheckboxEl = document.getElementById('config-negatives');
    const customErrorEl = document.getElementById('custom-pemdas-error');
    if (customErrorEl) {
        customErrorEl.classList.add('hidden');
    }

    const selectedMode = modeSelectEl ? modeSelectEl.value : 'level1';
    const allowNegatives = Boolean(negCheckboxEl && negCheckboxEl.checked);
    const problemSpec = generatePemdasProblem(selectedMode, { allowNegatives });
    loadPemdasProblem(problemSpec);
}

function handleCustomProblemSubmit() {
    const customInputEl = document.getElementById('custom-pemdas-input');
    const customErrorEl = document.getElementById('custom-pemdas-error');
    if (!customInputEl) {
        return;
    }

    try {
        const parsedProblem = parseCustomPemdasProblem(customInputEl.value);
        if (customErrorEl) {
            customErrorEl.classList.add('hidden');
        }
        loadPemdasProblem(parsedProblem);
    } catch (parseCustomError) {
        if (customErrorEl) {
            customErrorEl.textContent = parseCustomError.message || 'Enter a valid arithmetic expression.';
            customErrorEl.classList.remove('hidden');
        }
    }
}

function loadPemdasProblem(problemSpec) {
    if (!problemSpec) {
        return;
    }
    hidePemdasVisualExplanation();
    activeProblem = problemSpec;
    currentStepIdx = 0;

    if (problemSpec.modeKey && problemSpec.modeKey !== 'custom') {
        renderPemdasGuide(problemSpec.modeKey);
    }

    const titleEl = document.getElementById('pemdas-prompt-title');
    if (titleEl) {
        titleEl.textContent = problemSpec.promptTitle || 'Evaluate Step-by-Step (PEMDAS / GEMS Funnel)';
    }

    updateVerbalBanner(problemSpec);
    updateInputPlaceholders(problemSpec);
    resetInputsForNewProblem();
    clearFeedbackBanner();
    renderGemsPriorityBar();
    renderUnifiedFunnelStack(false);
    updateSideHintPanel();
}

function updateVerbalBanner(problemSpec) {
    const verbalBannerEl = document.getElementById('pemdas-verbal-banner');
    const verbalTextEl = document.getElementById('pemdas-verbal-text');
    if (!verbalBannerEl || !verbalTextEl) {
        return;
    }
    if (problemSpec.category === 'verbal_translate' && problemSpec.verbalPrompt) {
        verbalTextEl.textContent = `“${problemSpec.verbalPrompt}”`;
        verbalBannerEl.classList.remove('hidden');
    } else {
        verbalBannerEl.classList.add('hidden');
    }
}

function updateInputPlaceholders(problemSpec) {
    const stepInputEl = document.getElementById('pemdas-step-input');
    const finalInputEl = document.getElementById('pemdas-final-input');
    if (!stepInputEl || !finalInputEl) {
        return;
    }

    if (problemSpec.category === 'exponents_drill') {
        stepInputEl.placeholder = 'Expanded product (e.g. 2 * 2 * 2)...';
        finalInputEl.placeholder = 'Evaluated value (e.g. 8 or 8/27)...';
    } else if (problemSpec.category === 'verbal_translate') {
        stepInputEl.placeholder = 'Expression step (e.g. (8 + 5) * 3)...';
        finalInputEl.placeholder = 'Final evaluated value (e.g. 39)...';
    } else {
        stepInputEl.placeholder = 'Sub-result (e.g. 16) or next funnel line...';
        finalInputEl.placeholder = 'Final value (e.g. 24, 0.09, or 5)...';
    }
}

function resetInputsForNewProblem() {
    const stepInputEl = document.getElementById('pemdas-step-input');
    const finalInputEl = document.getElementById('pemdas-final-input');
    if (stepInputEl) {
        stepInputEl.value = '';
        stepInputEl.disabled = false;
        stepInputEl.classList.remove('border-red-500', 'bg-emerald-50', 'border-emerald-500');
        stepInputEl.focus();
    }
    if (finalInputEl) {
        finalInputEl.value = '';
        finalInputEl.disabled = false;
        finalInputEl.classList.remove('border-red-500', 'bg-emerald-50', 'border-emerald-500');
    }
}

function renderGemsPriorityBar() {
    const tierEls = document.querySelectorAll('#pemdas-gems-bar [data-gems-tier]');
    const tieBannerEl = document.getElementById('pemdas-tiebreaker-banner');
    if (!activeProblem) {
        return;
    }

    const totalSteps = activeProblem.steps.length;
    const isSolved = currentStepIdx >= totalSteps;
    const activeStep = isSolved ? null : activeProblem.steps[currentStepIdx];
    const completedTiers = new Set(
        activeProblem.steps.slice(0, currentStepIdx).map((stepItem) => stepItem.ruleTier)
    );
    const remainingTiers = new Set(
        activeProblem.steps.slice(currentStepIdx).map((stepItem) => stepItem.ruleTier)
    );

    tierEls.forEach((tierBoxEl) => {
        const tierCode = tierBoxEl.getAttribute('data-gems-tier');
        if (!isSolved && activeStep && activeStep.ruleTier === tierCode) {
            tierBoxEl.className = 'rounded-lg border px-2.5 py-1.5 flex items-center justify-between transition-all bg-indigo-600 border-indigo-600 text-white shadow-sm ring-2 ring-indigo-200';
        } else if (completedTiers.has(tierCode) && !remainingTiers.has(tierCode)) {
            tierBoxEl.className = 'rounded-lg border px-2.5 py-1.5 flex items-center justify-between transition-all bg-emerald-50 border-emerald-300 text-emerald-800';
        } else {
            tierBoxEl.className = 'rounded-lg border px-2.5 py-1.5 flex items-center justify-between transition-all bg-slate-50 border-slate-200 text-slate-500';
        }
    });

    if (!tieBannerEl) {
        return;
    }
    if (activeStep && activeStep.isTieBreakerLtoR) {
        tieBannerEl.textContent = activeStep.ruleTier === 'MD'
            ? 'Left-to-Right Tie-Breaker Active: Multiplication (×) and Division (÷) tie in priority—solve the leftmost one first!'
            : 'Left-to-Right Tie-Breaker Active: Addition (+) and Subtraction (−) tie in priority—solve the leftmost one first!';
        tieBannerEl.classList.remove('hidden');
    } else {
        tieBannerEl.classList.add('hidden');
    }
}

function buildGivenStartRow(problemSpec) {
    const startLi = document.createElement('li');
    startLi.className = 'grid grid-cols-1 sm:grid-cols-12 items-center gap-2 px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200';

    const leftCol = document.createElement('div');
    leftCol.className = 'sm:col-span-3 flex items-center gap-2';
    const startBadge = document.createElement('span');
    startBadge.className = 'text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-200 text-slate-700';
    startBadge.textContent = 'Start';
    leftCol.appendChild(startBadge);

    const centerCol = document.createElement('div');
    centerCol.className = 'sm:col-span-6 text-center text-xl sm:text-2xl font-semibold text-gray-800 overflow-x-auto py-0.5';
    if (problemSpec.category === 'verbal_translate') {
        centerCol.className = 'sm:col-span-6 text-center text-xs sm:text-sm font-medium text-indigo-700 py-0.5';
        centerCol.textContent = 'Build grouped expression from phrase above ↓';
    } else {
        MathRenderer.renderInline(problemSpec.initialTex, centerCol);
    }

    const rightCol = document.createElement('div');
    rightCol.className = 'sm:col-span-3 flex sm:justify-end';
    const givenTag = document.createElement('span');
    givenTag.className = 'text-xs font-medium text-slate-500';
    givenTag.textContent = 'Given Expression';
    rightCol.appendChild(givenTag);

    startLi.appendChild(leftCol);
    startLi.appendChild(centerCol);
    startLi.appendChild(rightCol);
    return startLi;
}

function buildCompletedStepRow(stepItem) {
    const rowLi = document.createElement('li');
    rowLi.setAttribute('data-step-status', 'completed');
    rowLi.className = 'grid grid-cols-1 sm:grid-cols-12 items-center gap-2 px-3.5 py-2.5 rounded-lg bg-emerald-50/75 border border-emerald-200 transition-all';

    const leftCol = document.createElement('div');
    leftCol.className = 'sm:col-span-3 flex items-center gap-2 min-w-0';
    const checkCircle = document.createElement('span');
    checkCircle.className = 'w-5 h-5 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shrink-0';
    checkCircle.textContent = '✓';
    const rulePill = document.createElement('span');
    rulePill.className = 'text-xs font-semibold text-emerald-900 truncate';
    rulePill.textContent = stepItem.badgeLabel;
    leftCol.appendChild(checkCircle);
    leftCol.appendChild(rulePill);

    const centerCol = document.createElement('div');
    centerCol.className = 'sm:col-span-6 text-center text-lg sm:text-xl font-bold text-emerald-950 overflow-x-auto py-0.5';
    MathRenderer.renderInline(stepItem.afterRowTex, centerCol);

    const rightCol = document.createElement('div');
    rightCol.className = 'sm:col-span-3 flex sm:justify-end items-center';
    const calcChip = document.createElement('span');
    calcChip.className = 'text-xs font-semibold text-emerald-800 bg-white px-2 py-0.5 rounded border border-emerald-200 max-w-full overflow-x-auto';
    const summaryTex = stepItem.subExprTex && stepItem.subResultTex
        ? `${stepItem.subExprTex} = ${stepItem.subResultTex}`
        : stepItem.afterRowTex;
    MathRenderer.renderInline(summaryTex, calcChip);
    rightCol.appendChild(calcChip);

    rowLi.appendChild(leftCol);
    rowLi.appendChild(centerCol);
    rowLi.appendChild(rightCol);
    return rowLi;
}

function buildActiveStepRow(stepItem, isFinalStep) {
    const rowLi = document.createElement('li');
    rowLi.setAttribute('data-step-status', 'active');
    rowLi.className = 'grid grid-cols-1 sm:grid-cols-12 items-center gap-2 px-3.5 py-3 rounded-lg bg-indigo-50 border-2 border-indigo-400 shadow-sm transition-all';

    const leftCol = document.createElement('div');
    leftCol.className = 'sm:col-span-3 flex items-center gap-2 min-w-0 flex-wrap';
    const numCircle = document.createElement('span');
    numCircle.className = 'w-5 h-5 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0';
    numCircle.textContent = String(stepItem.stepNumber);
    const rulePill = document.createElement('span');
    rulePill.className = 'text-xs font-bold text-indigo-950 truncate';
    rulePill.textContent = stepItem.badgeLabel;
    leftCol.appendChild(numCircle);
    leftCol.appendChild(rulePill);

    if (stepItem.isTieBreakerLtoR) {
        const ltorChip = document.createElement('span');
        ltorChip.className = 'text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-200 text-amber-950 shrink-0';
        ltorChip.textContent = 'L→R';
        leftCol.appendChild(ltorChip);
    }

    const centerCol = document.createElement('div');
    centerCol.className = 'sm:col-span-6 text-center text-xl sm:text-2xl font-semibold text-gray-900 overflow-x-auto py-1';
    MathRenderer.renderInline(stepItem.beforeRowTex, centerCol);

    const rightCol = document.createElement('div');
    rightCol.className = 'sm:col-span-3 flex sm:justify-end';
    const actionPrompt = document.createElement('span');
    actionPrompt.className = isFinalStep
        ? 'text-xs font-semibold text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded'
        : 'text-xs font-semibold text-indigo-800 bg-indigo-100 px-2.5 py-1 rounded';
    actionPrompt.textContent = isFinalStep ? 'Enter Final ↓' : 'Enter Partial ↓';
    rightCol.appendChild(actionPrompt);

    rowLi.appendChild(leftCol);
    rowLi.appendChild(centerCol);
    rowLi.appendChild(rightCol);
    return rowLi;
}

function buildPendingStepRow(stepItem, isFinalStep) {
    const rowLi = document.createElement('li');
    rowLi.setAttribute('data-step-status', 'pending');
    rowLi.className = 'grid grid-cols-1 sm:grid-cols-12 items-center gap-2 px-3.5 py-2 rounded-lg bg-white/70 border border-slate-200 text-slate-400 transition-all';

    const leftCol = document.createElement('div');
    leftCol.className = 'sm:col-span-3 flex items-center gap-2 min-w-0';
    const numCircle = document.createElement('span');
    numCircle.className = 'w-5 h-5 rounded-full bg-slate-200 text-slate-600 text-xs font-bold flex items-center justify-center shrink-0';
    numCircle.textContent = String(stepItem.stepNumber);
    const rulePill = document.createElement('span');
    rulePill.className = 'text-xs font-medium text-slate-500 truncate';
    rulePill.textContent = stepItem.badgeLabel;
    leftCol.appendChild(numCircle);
    leftCol.appendChild(rulePill);

    const centerCol = document.createElement('div');
    centerCol.className = 'sm:col-span-6 text-center text-xs font-medium text-slate-400 italic';
    centerCol.textContent = `Pending: ${stepItem.badgeLabel} step`;

    const rightCol = document.createElement('div');
    rightCol.className = 'sm:col-span-3 flex sm:justify-end';
    const roleChip = document.createElement('span');
    roleChip.className = isFinalStep
        ? 'text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700'
        : 'text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-100 text-slate-500';
    roleChip.textContent = isFinalStep ? 'Final' : 'Partial';
    rightCol.appendChild(roleChip);

    rowLi.appendChild(leftCol);
    rowLi.appendChild(centerCol);
    rowLi.appendChild(rightCol);
    return rowLi;
}

function renderUnifiedFunnelStack(animateTransition = true) {
    const funnelListEl = document.getElementById('pemdas-funnel-list');
    const summaryEl = document.getElementById('pemdas-steps-summary');
    if (!funnelListEl || !activeProblem) {
        return;
    }

    const totalSteps = activeProblem.steps.length;
    const completedCount = Math.min(currentStepIdx, totalSteps);
    if (summaryEl) {
        summaryEl.textContent = `${completedCount} of ${totalSteps} steps completed`;
    }

    const rebuildDomRows = () => {
        funnelListEl.replaceChildren();
        funnelListEl.appendChild(buildGivenStartRow(activeProblem));

        activeProblem.steps.forEach((stepItem, stepIdx) => {
            const isFinalStep = stepIdx === totalSteps - 1;
            if (stepIdx < currentStepIdx) {
                funnelListEl.appendChild(buildCompletedStepRow(stepItem));
            } else if (stepIdx === currentStepIdx) {
                funnelListEl.appendChild(buildActiveStepRow(stepItem, isFinalStep));
            } else {
                funnelListEl.appendChild(buildPendingStepRow(stepItem, isFinalStep));
            }
        });
    };

    if (animateTransition) {
        ViewTransitions.update(funnelListEl, 'pemdas_funnel_', rebuildDomRows);
    } else {
        rebuildDomRows();
    }
}

function showFeedbackBanner(messageText, isSuccess, isMisconception = false) {
    const feedbackEl = document.getElementById('pemdas-step-feedback');
    if (!feedbackEl) {
        return;
    }
    feedbackEl.textContent = messageText;
    if (isSuccess) {
        feedbackEl.className = 'text-sm mt-2.5 text-center font-semibold rounded-lg px-3 py-2 bg-emerald-50 text-emerald-800 border border-emerald-200';
    } else if (isMisconception) {
        feedbackEl.className = 'text-sm mt-2.5 text-center font-semibold rounded-lg px-3 py-2 bg-amber-50 text-amber-900 border border-amber-300';
    } else {
        feedbackEl.className = 'text-sm mt-2.5 text-center font-medium rounded-lg px-3 py-2 bg-red-50 text-red-700 border border-red-200';
    }
}

function clearFeedbackBanner() {
    const feedbackEl = document.getElementById('pemdas-step-feedback');
    if (feedbackEl) {
        feedbackEl.className = 'text-sm mt-2.5 text-center hidden font-medium rounded-lg px-3 py-2';
        feedbackEl.textContent = '';
    }
}

function completeEntireProblem(celebrationMessage) {
    if (!activeProblem) {
        return;
    }
    hidePemdasVisualExplanation();
    currentStepIdx = activeProblem.steps.length;
    renderGemsPriorityBar();
    renderUnifiedFunnelStack(true);
    updateSideHintPanel();

    const stepInputEl = document.getElementById('pemdas-step-input');
    const finalInputEl = document.getElementById('pemdas-final-input');
    if (stepInputEl) {
        stepInputEl.value = '';
        stepInputEl.disabled = true;
    }
    if (finalInputEl) {
        finalInputEl.value = activeProblem.finalExpected;
        finalInputEl.disabled = true;
        finalInputEl.classList.remove('border-red-500');
        finalInputEl.classList.add('bg-emerald-50', 'border-emerald-500');
    }

    showFeedbackBanner(celebrationMessage, true, false);
    const nextBtnEl = document.getElementById('btn-next-pemdas');
    if (nextBtnEl) {
        nextBtnEl.focus();
    }
}

function commitStepFromHint(filledStepIdx, isFinalStep) {
    if (!activeProblem || filledStepIdx !== currentStepIdx) {
        return;
    }

    const filledStep = activeProblem.steps[filledStepIdx];
    if (isFinalStep || currentStepIdx + 1 >= activeProblem.steps.length) {
        completeEntireProblem(
            `Step ${filledStepIdx + 1} filled (${activeProblem.finalExpected}) — Funnel complete!`
        );
        return;
    }

    hidePemdasVisualExplanation();
    currentStepIdx++;
    renderGemsPriorityBar();
    renderUnifiedFunnelStack(true);
    updateSideHintPanel();

    const stepInputEl = document.getElementById('pemdas-step-input');
    if (stepInputEl) {
        stepInputEl.value = '';
        stepInputEl.classList.remove('border-red-500');
        stepInputEl.focus();
    }

    showFeedbackBanner(
        `Step ${filledStepIdx + 1} filled (${filledStep.expectedInput}) — moved to Step ${currentStepIdx + 1}! Press Tab 3x for Step ${currentStepIdx + 1} hints.`,
        true,
        false
    );
}

function handleStepKeydown(keyEvent) {
    if (keyEvent.key !== 'Enter' || !activeProblem || currentStepIdx >= activeProblem.steps.length) {
        return;
    }

    const stepInputEl = keyEvent.target;
    const checkOutcome = validatePemdasStepInput(activeProblem, currentStepIdx, stepInputEl.value);
    if (checkOutcome.isCorrect) {
        stepInputEl.classList.remove('border-red-500');
        hidePemdasVisualExplanation();
        currentStepIdx++;

        if (currentStepIdx >= activeProblem.steps.length) {
            completeEntireProblem(`Funnel complete! Final answer: ${activeProblem.finalExpected}`);
            return;
        }

        stepInputEl.value = '';
        renderGemsPriorityBar();
        renderUnifiedFunnelStack(true);
        updateSideHintPanel();
        showFeedbackBanner(checkOutcome.feedbackMessage, true, false);
        stepInputEl.focus();
    } else {
        stepInputEl.classList.add('border-red-500');
        showFeedbackBanner(
            checkOutcome.feedbackMessage,
            false,
            Boolean(checkOutcome.misconceptionCode)
        );
    }
}

function handleFinalKeydown(keyEvent) {
    if (keyEvent.key !== 'Enter' || !activeProblem) {
        return;
    }

    const finalInputEl = keyEvent.target;
    const checkOutcome = validatePemdasFinalInput(activeProblem, finalInputEl.value);
    if (checkOutcome.isCorrect) {
        finalInputEl.classList.remove('border-red-500');
        completeEntireProblem(checkOutcome.feedbackMessage);
    } else {
        finalInputEl.classList.add('border-red-500');
        showFeedbackBanner(
            checkOutcome.feedbackMessage,
            false,
            Boolean(checkOutcome.misconceptionCode)
        );
    }
}

function updateSideHintPanel() {
    const hintBoxEl = document.getElementById('pemdas-hint-content');
    if (!hintBoxEl || !activeProblem) {
        return;
    }
    hintBoxEl.replaceChildren();

    if (currentStepIdx >= activeProblem.steps.length) {
        const solvedBox = document.createElement('div');
        solvedBox.className = 'p-4 bg-emerald-100 text-emerald-900 rounded-lg font-semibold text-center space-y-3';
        const solvedMsg = document.createElement('p');
        solvedMsg.textContent = `Solved! Every funnel step narrowed cleanly to ${activeProblem.finalExpected}.`;
        const nextBtn = document.createElement('button');
        nextBtn.id = 'btn-next-pemdas';
        nextBtn.type = 'button';
        nextBtn.className = 'w-full py-2 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider rounded-md transition shadow-sm';
        nextBtn.textContent = 'Next Problem →';
        nextBtn.addEventListener('click', startGeneratedProblem);
        solvedBox.appendChild(solvedMsg);
        solvedBox.appendChild(nextBtn);
        hintBoxEl.appendChild(solvedBox);
        return;
    }

    const activeStep = activeProblem.steps[currentStepIdx];
    const stepBadge = document.createElement('p');
    stepBadge.className = 'font-bold text-indigo-900';
    stepBadge.textContent = `Step ${currentStepIdx + 1} of ${activeProblem.steps.length} — ${activeStep.badgeLabel}`;

    const stepGuide = document.createElement('p');
    stepGuide.className = 'text-indigo-800 mt-1';
    stepGuide.textContent = activeStep.description;

    const tipNote = document.createElement('p');
    tipNote.className = 'text-xs text-indigo-600 mt-3 pt-2 border-t border-indigo-200/70';
    tipNote.textContent = 'Stuck? Press Tab inside either input box to open the 3-frame token-morphing animation.';

    hintBoxEl.appendChild(stepBadge);
    hintBoxEl.appendChild(stepGuide);
    hintBoxEl.appendChild(tipNote);
}
