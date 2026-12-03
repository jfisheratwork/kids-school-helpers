/**
 * 3-Frame KaTeX \htmlId Funnel Animation Controller for Order of Operations.
 * Integrates SharedAnimationPlayer with continuous multi-step Tab progression (autoplay: false):
 *   - Tab x3 on Step k steps through Frames 1/3 -> 2/3 -> 3/3.
 *   - Next Tab (4th Tab, or Fill Answer click) fills Step k's answer and advances to Step k + 1.
 */

import { SharedAnimationPlayer } from '../../shared/js/animation-player.js';

const animationPlayer = new SharedAnimationPlayer({
    pulseTargetId: 'hint-system-container'
});

function shouldInterceptDocumentTab(activeEl, stepInputEl, finalInputEl) {
    const viewInteractiveEl = document.getElementById('interactive-workspace');
    if (!viewInteractiveEl || viewInteractiveEl.classList.contains('hidden')) {
        return false;
    }
    if (!activeEl || activeEl === document.body) {
        return true;
    }
    if (activeEl === stepInputEl || activeEl === finalInputEl) {
        return true;
    }
    const hintContainerEl = document.getElementById('hint-system-container');
    if (hintContainerEl && hintContainerEl.contains(activeEl) && activeEl.tagName !== 'INPUT') {
        return true;
    }
    return false;
}

/**
 * Binds continuous multi-stage Tab key visual hint progression to Box 1, Box 2,
 * and unfocused solver workspace states (e.g., immediately after a browser refresh).
 */
export function attachPemdasHintListener(
    stepInputEl,
    finalInputEl,
    getProblemFn,
    getStepIndexFn,
    onCommitHintStepFn
) {
    animationPlayer.bindEvents();

    document.addEventListener('keydown', (keyEvent) => {
        if (keyEvent.key !== 'Tab' || keyEvent.shiftKey) {
            return;
        }
        const currentProblem = getProblemFn();
        const stepIdx = getStepIndexFn();
        if (!currentProblem || !Array.isArray(currentProblem.steps) || stepIdx >= currentProblem.steps.length) {
            return;
        }
        if (!shouldInterceptDocumentTab(document.activeElement, stepInputEl, finalInputEl)) {
            return;
        }

        keyEvent.preventDefault();
        if (
            stepInputEl &&
            !stepInputEl.disabled &&
            document.activeElement !== stepInputEl &&
            document.activeElement !== finalInputEl
        ) {
            stepInputEl.focus();
        }
        playNextPemdasHint(
            currentProblem,
            stepIdx,
            stepInputEl,
            finalInputEl,
            onCommitHintStepFn
        );
    });
}

/**
 * Opens or advances the 3-frame token-morphing hint, and on the 4th Tab fills the step
 * answer and advances the funnel solver to the next step.
 */
export function playNextPemdasHint(
    problemSpec,
    stepIdx,
    stepInputEl,
    finalInputEl,
    onCommitHintStepFn
) {
    if (!problemSpec || !Array.isArray(problemSpec.steps) || stepIdx >= problemSpec.steps.length) {
        return;
    }

    const isFinalStep = stepIdx === problemSpec.steps.length - 1;
    const activeStep = problemSpec.steps[stepIdx];
    const hintContentEl = document.getElementById('pemdas-hint-content');

    const fillAndAdvanceStep = () => {
        if (isFinalStep && finalInputEl) {
            SharedAnimationPlayer.fillInputElement(finalInputEl, problemSpec.finalExpected);
        } else if (stepInputEl) {
            SharedAnimationPlayer.fillInputElement(stepInputEl, activeStep.expectedInput);
        }

        if (typeof onCommitHintStepFn === 'function') {
            onCommitHintStepFn(stepIdx, isFinalStep);
        }
    };

    animationPlayer.handleTabKey({
        stepKey: `pemdas-step-${stepIdx}-${activeStep.type}`,
        frames: activeStep.animationFrames || [activeStep.afterRowTex],
        captions: activeStep.frameCaptions || [],
        autoplay: false,
        fillInputFn: fillAndAdvanceStep,
        onOpen: () => {
            if (!hintContentEl) {
                return;
            }
            hintContentEl.replaceChildren();

            const stepHeaderPara = document.createElement('p');
            stepHeaderPara.className = 'font-bold text-indigo-950 text-xs uppercase tracking-wider';
            stepHeaderPara.textContent = `Step ${stepIdx + 1} of ${problemSpec.steps.length} — ${activeStep.badgeLabel}`;
            hintContentEl.appendChild(stepHeaderPara);

            const descPara = document.createElement('p');
            descPara.className = 'text-indigo-900 font-medium mt-1';
            descPara.textContent = activeStep.description;
            hintContentEl.appendChild(descPara);

            if (activeStep.isTieBreakerLtoR) {
                const tieBanner = document.createElement('div');
                tieBanner.className = 'mt-2 text-xs font-semibold text-amber-900 bg-amber-100/90 border border-amber-300 rounded px-2.5 py-1.5';
                tieBanner.textContent = activeStep.ruleTier === 'MD'
                    ? 'Left-to-Right Tie-Breaker: Multiplication and Division share the same priority—solve whichever comes first from left to right!'
                    : 'Left-to-Right Tie-Breaker: Addition and Subtraction share the same priority—solve whichever comes first from left to right!';
                hintContentEl.appendChild(tieBanner);
            }

            const controlsNote = document.createElement('div');
            controlsNote.className = 'mt-2 text-xs text-indigo-600 bg-white/80 border border-indigo-100 rounded px-2.5 py-1.5';
            controlsNote.textContent = isFinalStep
                ? 'Press Tab (or Next →) through 3/3, then press Tab once more to fill the Final Answer and finish!'
                : 'Press Tab (or Next →) through 3/3, then press Tab once more to fill this step and move to the next step!';
            hintContentEl.appendChild(controlsNote);
        }
    });
}

/**
 * Hides the visual explanation panel when starting a new problem or advancing a step.
 */
export function hidePemdasVisualExplanation() {
    animationPlayer.hide();
}
