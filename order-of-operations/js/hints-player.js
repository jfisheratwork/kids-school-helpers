/**
 * 3-Frame KaTeX \htmlId Funnel Animation Controller for Order of Operations.
 * Integrates SharedAnimationPlayer with manual-advance Tab stepping (autoplay: false).
 */

import { SharedAnimationPlayer } from '../../shared/js/animation-player.js';

const animationPlayer = new SharedAnimationPlayer({
    pulseTargetId: 'hint-system-container'
});

/**
 * Binds multi-stage Tab key visual hint progression to Box 1 and Box 2 inputs.
 */
export function attachPemdasHintListener(stepInputEl, finalInputEl, getProblemFn, getStepIndexFn) {
    animationPlayer.bindEvents();

    const bindInputTab = (targetInputEl) => {
        if (!targetInputEl) {
            return;
        }
        targetInputEl.addEventListener('keydown', (keyEvent) => {
            if (keyEvent.key === 'Tab') {
                keyEvent.preventDefault();
                playNextPemdasHint(
                    getProblemFn(),
                    getStepIndexFn(),
                    stepInputEl,
                    finalInputEl,
                    targetInputEl
                );
            }
        });
    };

    bindInputTab(stepInputEl);
    bindInputTab(finalInputEl);
}

/**
 * Opens or advances the 3-frame token-morphing hint and populates the appropriate input on the final frame.
 */
export function playNextPemdasHint(problemSpec, stepIdx, stepInputEl, finalInputEl, sourceInputEl) {
    if (!problemSpec || !Array.isArray(problemSpec.steps) || stepIdx >= problemSpec.steps.length) {
        return;
    }

    const isFinalStep = stepIdx === problemSpec.steps.length - 1;
    const shouldTargetFinal = isFinalStep || (sourceInputEl && finalInputEl && sourceInputEl === finalInputEl);
    const activeStep = problemSpec.steps[stepIdx];
    const hintContentEl = document.getElementById('pemdas-hint-content');

    const fillTargetInput = () => {
        if (shouldTargetFinal && finalInputEl) {
            SharedAnimationPlayer.fillInputElement(finalInputEl, problemSpec.finalExpected);
        } else if (stepInputEl) {
            SharedAnimationPlayer.fillInputElement(stepInputEl, activeStep.expectedInput);
        }
    };

    animationPlayer.handleTabKey({
        stepKey: `pemdas-step-${stepIdx}-${activeStep.type}`,
        frames: activeStep.animationFrames || [activeStep.afterRowTex],
        captions: activeStep.frameCaptions || [],
        autoplay: false,
        fillInputFn: fillTargetInput,
        onOpen: () => {
            if (!hintContentEl) {
                return;
            }
            hintContentEl.replaceChildren();

            const descPara = document.createElement('p');
            descPara.className = 'text-indigo-900 font-medium';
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
            controlsNote.textContent = 'Press Next → or Tab to step through frames 1/3 → 3/3, then press Tab again (or click Fill Answer) to populate the input.';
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
