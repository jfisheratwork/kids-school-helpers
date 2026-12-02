/**
 * Collapsible How-To Guide Controller for Order of Operations (PEMDAS / GEMS) & Exponents.
 * Synchronizes topic pills with Problem Config and renders inline KaTeX safely via TreeWalker.
 */

// KaTeX v0.16.10 Release Notes: https://github.com/KaTeX/KaTeX/releases/tag/v0.16.10
// Role: Renders inline mathematical expressions inside the collapsible How-To reference drawer.
import { MathRenderer } from '../../shared/js/renderer.js';

const MODE_TO_GUIDE_TOPIC = {
    level1: 'pemdas_core',
    level2: 'nested_exponents',
    level3: 'nested_exponents',
    level4: 'rationals_bars',
    exponents_drill: 'exponents_drill',
    verbal_translate: 'verbal_translate'
};

const GUIDE_TOPICS = {
    pemdas_core: {
        title: 'How to Solve: Order of Operations Funnel & Left-to-Right Rules (Level 1)',
        intro: 'Use the GEMS / PEMDAS priority order to shrink an expression one step at a time into a V-shaped funnel—and remember that $\\times$ & $\\div$ tie, and $+$ & $-$ tie!',
        steps: [
            ['1. Grouping Symbols First', 'Always compute operations inside parentheses $()$ before anything outside them (for example, in $24 \\div 4 \\times 2 + (9 - 5)$, compute $9 - 5 = 4$ first).'],
            ['2. Multiply & Divide Tie (Left to Right!)', 'Multiplication and division have EQUAL priority. Scan from left to right: in $24 \\div 4 \\times 2$, divide $24 \\div 4 = 6$ first, then $6 \\times 2 = 12$ (never $4 \\times 2$ first!).'],
            ['3. Add & Subtract Tie (Left to Right!)', 'Addition and subtraction also share equal priority. In $15 - 6 + 4$, subtract $15 - 6 = 9$ first, then add $9 + 4 = 13$.'],
            ['4. Narrow the Funnel Line by Line', 'Bring untouched numbers straight down on each row until a single value remains at the bottom of the funnel.']
        ]
    },
    nested_exponents: {
        title: 'How to Solve: Nested Brackets $[]$ & Exponents $b^e$ (Levels 2–3)',
        intro: 'When parentheses sit inside brackets $[ \\dots ( \\dots ) \\dots ]$, work from the inside out. Evaluate exponents before multiplying, dividing, adding, or subtracting.',
        steps: [
            ['1. Innermost Grouping Outward', 'In $3 \\times [18 - (4 + 2) \\times 2]$, solve the inner parentheses $(4 + 2) = 6$ first to get $3 \\times [18 - 6 \\times 2]$, then finish inside the brackets $[18 - 12] = 6$.'],
            ['2. Exponents Mean Repeated Multiplication', 'An exponent tells how many copies of the base multiply together: $3^2 = 3 \\times 3 = 9$ and $2^3 = 2 \\times 2 \\times 2 = 8$ (never base $\\times$ exponent!).'],
            ['3. Watch Negative Signs with Powers', 'With parentheses, $(-3)^2 = (-3) \\times (-3) = 9$. Without parentheses, $-3^2 = -(3 \\times 3) = -9$ because the exponent binds tighter than the minus sign.'],
            ['4. Finish $\\times / \\div$ then $+ / -$', 'In $(7 - 3)^2 + 18 \\div 3^2 \\times 4 \\rightarrow 4^2 + 18 \\div 9 \\times 4 \\rightarrow 16 + 2 \\times 4 = 24$.']
        ]
    },
    rationals_bars: {
        title: 'How to Solve: Fraction Bars & Rational Powers (Level 4)',
        intro: 'A horizontal fraction bar $\\frac{A}{B}$ acts like invisible parentheses around both the top (numerator) and the bottom (denominator).',
        steps: [
            ['1. Simplify the Numerator & Denominator Separately', 'In $\\frac{5^2 - 9}{2^3}$, evaluate the top $5^2 - 9 = 25 - 9 = 16$, then evaluate the bottom $2^3 = 8$.'],
            ['2. Divide or Reduce the Fraction Bar', 'Once top and bottom are single numbers, simplify the fraction: $\\frac{16}{8} = 2$.'],
            ['3. Fractional & Decimal Exponents', 'Apply the power to both numerator and denominator: $\\left(\\frac{1}{2}\\right)^2 = \\frac{1}{2} \\times \\frac{1}{2} = \\frac{1}{4}$, and $0.3^2 = 0.3 \\times 0.3 = 0.09$.'],
            ['4. Combine Remaining Operations', 'Finish all remaining $\\times / \\div$ left-to-right, then $+ / -$ in lowest terms.']
        ]
    },
    exponents_drill: {
        title: 'How to Solve: Exponents Foundations ($b^e$, $n^1$, and $n^0$)',
        intro: 'In $b^e$, the base $b$ is the factor being multiplied, and the exponent $e$ counts how many copies of $b$ are multiplied together.',
        steps: [
            ['1. Write Repeated Multiplication First', 'Expand $2^4 = 2 \\times 2 \\times 2 \\times 2$, $0.3^2 = 0.3 \\times 0.3$, or $\\left(\\frac{2}{3}\\right)^3 = \\frac{2}{3} \\times \\frac{2}{3} \\times \\frac{2}{3}$.'],
            ['2. Avoid the Base $\\times$ Exponent Trap', '$2^3$ means $2 \\times 2 \\times 2 = 8$, NOT $2 \\times 3 = 6$!'],
            ['3. First Power & Zero Power Rules', 'Any number to the $1\\text{st}$ power equals itself ($9^1 = 9$), and any non-zero number to the $0\\text{th}$ power equals $1$ ($7^0 = 1$).'],
            ['4. Multiply Step-by-Step for the Final Value', 'Group pairs as you multiply: $2 \\times 2 \\times 2 \\times 2 = 4 \\times 4 = 16$.']
        ]
    },
    verbal_translate: {
        title: 'How to Solve: Verbal-to-Expression Translator (5.OA.A.2)',
        intro: 'Word clues like "the sum of", "the difference between", or "then" tell you which operation must be grouped inside parentheses $()$ so it happens first.',
        steps: [
            ['1. Spot Operation Keywords', 'Sum $\\rightarrow +$, Difference $\\rightarrow -$, Product / Times / Double $\\rightarrow \\times$, Quotient / Divided by $\\rightarrow \\div$.'],
            ['2. Build the Inner Phrase First', 'In "Multiply the sum of $8$ and $5$ by $3$", the inner phrase is the sum $8 + 5$.'],
            ['3. Protect Earlier Low-Priority Steps with $()$', 'Wrap $8 + 5$ in parentheses before multiplying by $3$: $(8 + 5) \\times 3$. Without parentheses, $8 + 5 \\times 3$ would multiply $5 \\times 3$ first!'],
            ['4. Evaluate to Check Meaning', 'Compute $(8 + 5) \\times 3 = 13 \\times 3 = 39$ to confirm your expression matches the verbal description.']
        ]
    }
};

function renderInlineMathTokens(containerEl) {
    const textNodeList = [];
    const treeWalker = document.createTreeWalker(containerEl, window.NodeFilter.SHOW_TEXT, null, false);
    let currentTextNode = treeWalker.nextNode();
    while (currentTextNode) {
        if (currentTextNode.nodeValue && currentTextNode.nodeValue.includes('$')) {
            textNodeList.push(currentTextNode);
        }
        currentTextNode = treeWalker.nextNode();
    }

    textNodeList.forEach((targetTextNode) => {
        const segments = targetTextNode.nodeValue.split(/(\$[^$]+\$)/g);
        if (segments.length <= 1) {
            return;
        }
        const docFragment = document.createDocumentFragment();
        segments.forEach((segmentText) => {
            if (segmentText.startsWith('$') && segmentText.endsWith('$')) {
                const mathSpan = document.createElement('span');
                const latexBody = segmentText.substring(1, segmentText.length - 1);
                MathRenderer.renderInline(latexBody, mathSpan);
                docFragment.appendChild(mathSpan);
            } else if (segmentText.length > 0) {
                docFragment.appendChild(document.createTextNode(segmentText));
            }
        });
        targetTextNode.parentNode.replaceChild(docFragment, targetTextNode);
    });
}

/**
 * Renders the How-To guide card matching either a guide topic key or a solver modeKey.
 */
export function renderPemdasGuide(topicOrModeKey = 'level1') {
    const resolvedTopic = GUIDE_TOPICS[topicOrModeKey]
        ? topicOrModeKey
        : (MODE_TO_GUIDE_TOPIC[topicOrModeKey] || 'pemdas_core');
    const guideEntry = GUIDE_TOPICS[resolvedTopic];

    const titleEl = document.getElementById('guide-pemdas-title');
    if (titleEl) {
        titleEl.textContent = guideEntry.title;
        renderInlineMathTokens(titleEl);
    }

    const contentEl = document.getElementById('guide-pemdas-content');
    if (!contentEl) {
        return;
    }
    contentEl.replaceChildren();

    const introPara = document.createElement('p');
    introPara.className = 'text-gray-700 leading-relaxed font-medium mb-3';
    introPara.textContent = guideEntry.intro;
    contentEl.appendChild(introPara);

    const stepListEl = document.createElement('ol');
    stepListEl.className = 'list-none space-y-2.5 font-normal text-gray-800';

    guideEntry.steps.forEach(([stepHeading, stepDetail]) => {
        const listItem = document.createElement('li');
        listItem.className = 'leading-relaxed';

        const headingStrong = document.createElement('strong');
        headingStrong.className = 'font-bold text-indigo-700 mr-1.5';
        headingStrong.textContent = `${stepHeading}:`;

        listItem.appendChild(headingStrong);
        listItem.appendChild(document.createTextNode(` ${stepDetail}`));
        stepListEl.appendChild(listItem);
    });

    contentEl.appendChild(stepListEl);
    renderInlineMathTokens(contentEl);

    const navButtons = document.querySelectorAll('#guide-pemdas-nav button[data-guide-topic]');
    navButtons.forEach((pillBtn) => {
        const btnTopic = pillBtn.getAttribute('data-guide-topic');
        if (btnTopic === resolvedTopic) {
            pillBtn.className = 'px-3 py-1 text-xs font-semibold rounded-full bg-indigo-600 text-white shadow-sm transition-all';
        } else {
            pillBtn.className = 'px-3 py-1 text-xs font-medium rounded-full bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-all';
        }
    });
}

/**
 * Attaches click handlers for topic pills inside the collapsible guide drawer.
 */
export function initPemdasGuide() {
    const navContainer = document.getElementById('guide-pemdas-nav');
    if (navContainer) {
        navContainer.addEventListener('click', (clickEvent) => {
            const clickedBtn = clickEvent.target.closest('button[data-guide-topic]');
            if (clickedBtn) {
                renderPemdasGuide(clickedBtn.getAttribute('data-guide-topic'));
            }
        });
    }

    const modeSelect = document.getElementById('config-mode');
    renderPemdasGuide(modeSelect ? modeSelect.value : 'level1');
}
