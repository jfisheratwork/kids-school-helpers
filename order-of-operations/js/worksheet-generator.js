/**
 * Printable Worksheet & Line-by-Line Funnel Answer Key Generator
 * for Order of Operations (PEMDAS / GEMS) & Exponents.
 */

// KaTeX v0.16.10 Release Notes: https://github.com/KaTeX/KaTeX/releases/tag/v0.16.10
// Role: Typesets printable worksheet problems and line-by-line funnel Answer Keys.
import { MathRenderer } from '../../shared/js/renderer.js';
import { generatePemdasProblem } from './generator.js';

const PROBLEMS_PER_WORKSHEET_PAGE = 8;
const NEGATIVE_SAMPLE_RATE = 0.7;

/**
 * Attaches Generate and Print button handlers for Worksheet mode.
 */
export function initPemdasWorksheetGenerator() {
    const generateWsBtn = document.getElementById('btn-generate-worksheet');
    const printWsBtn = document.getElementById('btn-print-worksheet');

    if (generateWsBtn) {
        generateWsBtn.addEventListener('click', generatePemdasWorksheet);
    }
    if (printWsBtn) {
        printWsBtn.addEventListener('click', () => window.print());
    }
}

function createWorksheetHeader(titleText, isAnswerKeyPage) {
    const headerDiv = document.createElement('div');
    headerDiv.className = 'border-b-2 border-gray-800 pb-4 mb-6 flex justify-between items-end';

    const titleWrap = document.createElement('div');
    const headingEl = document.createElement('h2');
    headingEl.className = 'text-2xl font-bold text-gray-900';
    headingEl.textContent = isAnswerKeyPage ? `${titleText} — Funnel Answer Key` : titleText;
    const subEl = document.createElement('p');
    subEl.className = 'text-xs text-gray-500 mt-1';
    subEl.textContent = isAnswerKeyPage
        ? 'Line-by-line PEMDAS / GEMS funnel reductions and exact answers.'
        : 'Show each funnel step line-by-line beneath the expression and circle your final answer.';
    titleWrap.appendChild(headingEl);
    titleWrap.appendChild(subEl);
    headerDiv.appendChild(titleWrap);

    if (!isAnswerKeyPage) {
        const metaWrap = document.createElement('div');
        metaWrap.className = 'text-sm text-gray-600 space-y-2 text-right';
        const nameLine = document.createElement('div');
        nameLine.textContent = 'Name: _______________________';
        const dateLine = document.createElement('div');
        dateLine.textContent = 'Date: ________________________';
        metaWrap.appendChild(nameLine);
        metaWrap.appendChild(dateLine);
        headerDiv.appendChild(metaWrap);
    }

    return headerDiv;
}

function createStudentProblemBox(problemSpec, displayNumber) {
    const cardDiv = document.createElement('div');
    cardDiv.className = 'border border-gray-300 rounded-lg p-4 min-h-[1.9in] flex flex-col justify-between bg-white';

    const topRow = document.createElement('div');
    topRow.className = 'space-y-2';

    const labelRow = document.createElement('div');
    labelRow.className = 'flex items-center justify-between text-xs font-bold text-gray-500';
    const numSpan = document.createElement('span');
    numSpan.textContent = `${displayNumber}.`;
    labelRow.appendChild(numSpan);
    topRow.appendChild(labelRow);

    if (problemSpec.category === 'verbal_translate' && problemSpec.verbalPrompt) {
        const phrasePara = document.createElement('p');
        phrasePara.className = 'text-sm font-semibold text-gray-900 leading-snug';
        phrasePara.textContent = `“${problemSpec.verbalPrompt}”`;
        topRow.appendChild(phrasePara);
    } else {
        const mathBox = document.createElement('div');
        mathBox.className = 'text-center text-lg font-semibold text-gray-900 py-1';
        MathRenderer.renderInline(problemSpec.initialTex, mathBox);
        topRow.appendChild(mathBox);
    }

    const answerLine = document.createElement('div');
    answerLine.className = 'border-t border-dashed border-gray-300 pt-2 text-xs text-gray-500 flex justify-between';
    const hintText = document.createElement('span');
    hintText.textContent = problemSpec.category === 'verbal_translate' ? 'Expression:' : 'Funnel Workspace';
    const finalBlank = document.createElement('span');
    finalBlank.textContent = 'Final Answer: ____________';
    answerLine.appendChild(hintText);
    answerLine.appendChild(finalBlank);

    cardDiv.appendChild(topRow);
    cardDiv.appendChild(answerLine);
    return cardDiv;
}

function createAnswerKeyBox(problemSpec, displayNumber) {
    const keyCard = document.createElement('div');
    keyCard.className = 'border border-emerald-200 bg-emerald-50/30 rounded-lg p-3 space-y-1.5';

    const topHeader = document.createElement('div');
    topHeader.className = 'flex items-center justify-between border-b border-emerald-200/70 pb-1';
    const numLabel = document.createElement('span');
    numLabel.className = 'text-xs font-bold text-gray-700';
    numLabel.textContent = `${displayNumber}.`;
    const ansBadge = document.createElement('span');
    ansBadge.className = 'text-xs font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded';
    MathRenderer.renderInline(`\\text{Ans: } \\mathbf{${problemSpec.finalTex}}`, ansBadge);
    topHeader.appendChild(numLabel);
    topHeader.appendChild(ansBadge);
    keyCard.appendChild(topHeader);

    const funnelLinesWrap = document.createElement('div');
    funnelLinesWrap.className = 'space-y-1 text-center text-sm text-gray-800 pt-1';

    if (problemSpec.category === 'verbal_translate' && problemSpec.verbalPrompt) {
        const phraseSmall = document.createElement('p');
        phraseSmall.className = 'text-[11px] text-gray-600 italic';
        phraseSmall.textContent = problemSpec.verbalPrompt;
        funnelLinesWrap.appendChild(phraseSmall);
    } else {
        const startLine = document.createElement('div');
        MathRenderer.renderInline(problemSpec.initialTex, startLine);
        funnelLinesWrap.appendChild(startLine);
    }

    problemSpec.steps.forEach((stepItem) => {
        const rowDiv = document.createElement('div');
        rowDiv.className = 'flex items-center justify-center gap-2 text-xs';
        const mathSpan = document.createElement('span');
        MathRenderer.renderInline(`= ${stepItem.afterRowTex}`, mathSpan);
        const ruleSpan = document.createElement('span');
        ruleSpan.className = 'text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded';
        ruleSpan.textContent = stepItem.badgeLabel;
        rowDiv.appendChild(mathSpan);
        rowDiv.appendChild(ruleSpan);
        funnelLinesWrap.appendChild(rowDiv);
    });

    keyCard.appendChild(funnelLinesWrap);
    return keyCard;
}

/**
 * Generates printable student funnel worksheet pages and worked funnel Answer Keys.
 */
export function generatePemdasWorksheet() {
    const modeSelectEl = document.getElementById('ws-mode');
    const negCheckEl = document.getElementById('ws-negatives');
    const countSelectEl = document.getElementById('ws-num-problems');
    const keyCheckEl = document.getElementById('ws-key');
    const printBtnEl = document.getElementById('btn-print-worksheet');
    const docContainerEl = document.getElementById('worksheet-document');
    if (!docContainerEl) {
        return;
    }

    const selectedMode = modeSelectEl ? modeSelectEl.value : 'level1';
    const allowNegatives = Boolean(negCheckEl && negCheckEl.checked);
    const totalProblems = countSelectEl ? parseInt(countSelectEl.value, 10) : PROBLEMS_PER_WORKSHEET_PAGE;
    const includeKey = keyCheckEl ? keyCheckEl.checked : true;

    const generatedList = [];
    for (let probIdx = 0; probIdx < totalProblems; probIdx++) {
        generatedList.push(
            generatePemdasProblem(selectedMode, {
                allowNegatives: allowNegatives && Math.random() < NEGATIVE_SAMPLE_RATE
            })
        );
    }

    const modeTitle = modeSelectEl
        ? modeSelectEl.options[modeSelectEl.selectedIndex].text.split(':')[0]
        : 'Order of Operations';

    docContainerEl.replaceChildren();

    const pageCount = Math.ceil(totalProblems / PROBLEMS_PER_WORKSHEET_PAGE);
    for (let pageIdx = 0; pageIdx < pageCount; pageIdx++) {
        const pageDiv = document.createElement('div');
        pageDiv.className = 'worksheet-page p-8 bg-white mx-auto';
        pageDiv.appendChild(createWorksheetHeader(`Order of Operations — ${modeTitle}`, false));

        const gridDiv = document.createElement('div');
        gridDiv.className = 'grid grid-cols-1 md:grid-cols-2 gap-5 print:grid-cols-2';
        const sliceStart = pageIdx * PROBLEMS_PER_WORKSHEET_PAGE;
        const sliceEnd = Math.min(sliceStart + PROBLEMS_PER_WORKSHEET_PAGE, totalProblems);

        for (let itemIdx = sliceStart; itemIdx < sliceEnd; itemIdx++) {
            gridDiv.appendChild(createStudentProblemBox(generatedList[itemIdx], itemIdx + 1));
        }
        pageDiv.appendChild(gridDiv);
        docContainerEl.appendChild(pageDiv);
    }

    if (includeKey) {
        for (let keyPageIdx = 0; keyPageIdx < pageCount; keyPageIdx++) {
            const keyPageDiv = document.createElement('div');
            keyPageDiv.className = 'worksheet-page p-8 bg-white mx-auto';
            keyPageDiv.appendChild(createWorksheetHeader(`Order of Operations — ${modeTitle}`, true));

            const keyGridDiv = document.createElement('div');
            keyGridDiv.className = 'grid grid-cols-1 md:grid-cols-2 gap-4 print:grid-cols-2';
            const keyStart = keyPageIdx * PROBLEMS_PER_WORKSHEET_PAGE;
            const keyEnd = Math.min(keyStart + PROBLEMS_PER_WORKSHEET_PAGE, totalProblems);

            for (let keyItemIdx = keyStart; keyItemIdx < keyEnd; keyItemIdx++) {
                keyGridDiv.appendChild(createAnswerKeyBox(generatedList[keyItemIdx], keyItemIdx + 1));
            }
            keyPageDiv.appendChild(keyGridDiv);
            docContainerEl.appendChild(keyPageDiv);
        }
    }

    if (printBtnEl) {
        printBtnEl.classList.remove('hidden');
    }
}
