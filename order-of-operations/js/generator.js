/**
 * Order of Operations (PEMDAS / GEMS), Exponents Foundations, and Verbal-to-Expression
 * Problem Generator, Canonical Step Resolver, and Misconception Validator.
 *
 * Pedagogical Specification: order-of-operations/specs/01-overview-and-pedagogy.md
 */

import { Fraction } from '../../shared/js/fraction.js';
import {
    parseExpression,
    evaluateAstExact,
    powFraction,
    getTerminatingDecimalScale,
    formatNumberPlain,
    formatNumberTex,
    astToPlainString,
    astToLatex,
    areAstsEquivalent,
    normalizeParsedAst
} from './parser.js';

const MAX_GENERATION_ATTEMPTS = 25;

function pickRandomItem(itemPool) {
    return itemPool[Math.floor(Math.random() * itemPool.length)];
}

function randomIntInclusive(minBound, maxBound) {
    return Math.floor(Math.random() * (maxBound - minBound + 1)) + minBound;
}

function buildAcceptedScalarStrings(frac, preferredMode) {
    const primaryStr = formatNumberPlain(frac, preferredMode);
    const acceptedSet = new Set([primaryStr, frac.toString()]);
    const decScale = getTerminatingDecimalScale(frac.d);
    if (decScale !== null) {
        acceptedSet.add(formatNumberPlain(frac, 'decimal'));
    }
    return Array.from(acceptedSet);
}

function resolveResultDisplayMode(nodeA, nodeB, resultFrac) {
    if (resultFrac.d === 1) {
        return 'int';
    }
    const hasDecimalInput =
        (nodeA && nodeA.displayMode === 'decimal') ||
        (nodeB && nodeB.displayMode === 'decimal');
    if (hasDecimalInput && getTerminatingDecimalScale(resultFrac.d) !== null) {
        return 'decimal';
    }
    return 'fraction';
}

function findLeftmostGroupingContainer(scopeNode) {
    if (!scopeNode || scopeNode.type === 'literal') {
        return null;
    }
    if (scopeNode.type === 'group' || scopeNode.type === 'frac_bar') {
        return scopeNode;
    }
    if (scopeNode.type === 'unary_minus') {
        return findLeftmostGroupingContainer(scopeNode.operand);
    }
    if (scopeNode.type === 'exp') {
        return (
            findLeftmostGroupingContainer(scopeNode.base) ||
            findLeftmostGroupingContainer(scopeNode.exponent)
        );
    }
    return (
        findLeftmostGroupingContainer(scopeNode.left) ||
        findLeftmostGroupingContainer(scopeNode.right)
    );
}

function findLeftmostExpNode(scopeNode) {
    if (!scopeNode || scopeNode.type === 'literal') {
        return null;
    }
    if (scopeNode.type === 'exp') {
        if (scopeNode.exponent.type !== 'literal') {
            return findLeftmostExpNode(scopeNode.exponent) || scopeNode;
        }
        return scopeNode;
    }
    if (scopeNode.type === 'unary_minus') {
        return findLeftmostExpNode(scopeNode.operand);
    }
    if (scopeNode.type === 'binop') {
        return findLeftmostExpNode(scopeNode.left) || findLeftmostExpNode(scopeNode.right);
    }
    return null;
}

function findLeftmostTierBinop(scopeNode, opPair, parentNode = null) {
    if (!scopeNode || scopeNode.type === 'literal') {
        return null;
    }
    if (scopeNode.type === 'unary_minus') {
        return findLeftmostTierBinop(scopeNode.operand, opPair, scopeNode);
    }
    if (scopeNode.type === 'binop') {
        const leftMatch = findLeftmostTierBinop(scopeNode.left, opPair, scopeNode);
        if (leftMatch) {
            return leftMatch;
        }
        if (opPair.includes(scopeNode.op)) {
            return { targetNode: scopeNode, parentBinop: parentNode };
        }
        return findLeftmostTierBinop(scopeNode.right, opPair, scopeNode);
    }
    return null;
}

function resolveNextRedexInScope(scopeNode, enclosingGroupInfo = null) {
    const innerGroup = findLeftmostGroupingContainer(scopeNode);
    if (innerGroup) {
        if (innerGroup.type === 'group') {
            const bracketLabel = innerGroup.bracket === 'bracket' ? 'Brackets []' : 'Parens ()';
            return resolveNextRedexInScope(innerGroup.child, {
                containerNode: innerGroup,
                containerKind: innerGroup.bracket,
                badgeLabel: bracketLabel
            });
        }
        if (innerGroup.num.type !== 'literal') {
            return resolveNextRedexInScope(innerGroup.num, {
                containerNode: innerGroup,
                containerKind: 'frac_num',
                badgeLabel: 'Fraction Top'
            });
        }
        if (innerGroup.den.type !== 'literal') {
            return resolveNextRedexInScope(innerGroup.den, {
                containerNode: innerGroup,
                containerKind: 'frac_den',
                badgeLabel: 'Fraction Bottom'
            });
        }
        return {
            redexNode: innerGroup,
            stepType: 'eval_frac_bar',
            ruleTier: 'G',
            badgeLabel: 'Fraction Bar',
            isTieBreakerLtoR: false,
            enclosingGroupInfo: null,
            siblingRightOp: null
        };
    }

    const expMatch = findLeftmostExpNode(scopeNode);
    if (expMatch) {
        return {
            redexNode: expMatch,
            stepType: enclosingGroupInfo ? 'eval_grouping' : 'eval_exponent',
            ruleTier: enclosingGroupInfo ? 'G' : 'E',
            badgeLabel: enclosingGroupInfo ? enclosingGroupInfo.badgeLabel : 'Exponents',
            isTieBreakerLtoR: false,
            enclosingGroupInfo,
            siblingRightOp: null
        };
    }

    const mdMatch = findLeftmostTierBinop(scopeNode, ['*', '/']);
    if (mdMatch) {
        const hasSameTierParent = Boolean(
            mdMatch.parentBinop &&
            mdMatch.parentBinop.type === 'binop' &&
            (mdMatch.parentBinop.op === '*' || mdMatch.parentBinop.op === '/') &&
            mdMatch.parentBinop.left.id === mdMatch.targetNode.id
        );
        return {
            redexNode: mdMatch.targetNode,
            stepType: enclosingGroupInfo ? 'eval_grouping' : 'eval_mult_div',
            ruleTier: enclosingGroupInfo ? 'G' : 'MD',
            badgeLabel: enclosingGroupInfo
                ? enclosingGroupInfo.badgeLabel
                : hasSameTierParent ? '× / ÷ (L→R)' : '× / ÷',
            isTieBreakerLtoR: hasSameTierParent,
            enclosingGroupInfo,
            siblingRightOp: hasSameTierParent ? mdMatch.parentBinop : null
        };
    }

    const asMatch = findLeftmostTierBinop(scopeNode, ['+', '-']);
    if (asMatch) {
        const hasSameTierParent = Boolean(
            asMatch.parentBinop &&
            asMatch.parentBinop.type === 'binop' &&
            (asMatch.parentBinop.op === '+' || asMatch.parentBinop.op === '-') &&
            asMatch.parentBinop.left.id === asMatch.targetNode.id
        );
        return {
            redexNode: asMatch.targetNode,
            stepType: enclosingGroupInfo ? 'eval_grouping' : 'eval_add_sub',
            ruleTier: enclosingGroupInfo ? 'G' : 'AS',
            badgeLabel: enclosingGroupInfo
                ? enclosingGroupInfo.badgeLabel
                : hasSameTierParent ? '+ / − (L→R)' : '+ / −',
            isTieBreakerLtoR: hasSameTierParent,
            enclosingGroupInfo,
            siblingRightOp: hasSameTierParent ? asMatch.parentBinop : null
        };
    }
    return null;
}

function replaceAstNodeById(astNode, targetId, replacementNode) {
    if (astNode.id === targetId) {
        return replacementNode;
    }
    if (astNode.type === 'literal') {
        return astNode;
    }
    if (astNode.type === 'group') {
        return { ...astNode, child: replaceAstNodeById(astNode.child, targetId, replacementNode) };
    }
    if (astNode.type === 'unary_minus') {
        return { ...astNode, operand: replaceAstNodeById(astNode.operand, targetId, replacementNode) };
    }
    if (astNode.type === 'frac_bar') {
        return {
            ...astNode,
            num: replaceAstNodeById(astNode.num, targetId, replacementNode),
            den: replaceAstNodeById(astNode.den, targetId, replacementNode)
        };
    }
    if (astNode.type === 'exp') {
        return {
            ...astNode,
            base: replaceAstNodeById(astNode.base, targetId, replacementNode),
            exponent: replaceAstNodeById(astNode.exponent, targetId, replacementNode)
        };
    }
    return {
        ...astNode,
        left: replaceAstNodeById(astNode.left, targetId, replacementNode),
        right: replaceAstNodeById(astNode.right, targetId, replacementNode)
    };
}

function findDirectUnaryMinusParent(astRoot, targetId) {
    if (!astRoot || astRoot.type === 'literal') {
        return null;
    }
    if (astRoot.type === 'unary_minus' && astRoot.operand.id === targetId) {
        return astRoot;
    }
    if (astRoot.type === 'group') return findDirectUnaryMinusParent(astRoot.child, targetId);
    if (astRoot.type === 'unary_minus') return findDirectUnaryMinusParent(astRoot.operand, targetId);
    if (astRoot.type === 'frac_bar') {
        return (
            findDirectUnaryMinusParent(astRoot.num, targetId) ||
            findDirectUnaryMinusParent(astRoot.den, targetId)
        );
    }
    if (astRoot.type === 'exp') {
        return (
            findDirectUnaryMinusParent(astRoot.base, targetId) ||
            findDirectUnaryMinusParent(astRoot.exponent, targetId)
        );
    }
    return (
        findDirectUnaryMinusParent(astRoot.left, targetId) ||
        findDirectUnaryMinusParent(astRoot.right, targetId)
    );
}

function buildStepDescription(redexInfo, subExprPlain, subResultPlain) {
    const { redexNode, enclosingGroupInfo, isTieBreakerLtoR, siblingRightOp } = redexInfo;
    if (redexInfo.stepType === 'eval_frac_bar') {
        return `Simplify the fraction bar by dividing numerator by denominator (${subExprPlain}).`;
    }
    if (enclosingGroupInfo) {
        if (enclosingGroupInfo.containerKind === 'frac_num') {
            return `Work inside the fraction numerator first: evaluate ${subExprPlain}.`;
        }
        if (enclosingGroupInfo.containerKind === 'frac_den') {
            return `Work inside the fraction denominator next: evaluate ${subExprPlain}.`;
        }
        const groupWord = enclosingGroupInfo.containerKind === 'bracket' ? 'brackets []' : 'parentheses ()';
        return `Grouping first: evaluate ${subExprPlain} inside the ${groupWord}.`;
    }
    if (redexNode.type === 'exp') {
        return `Evaluate the exponent ${subExprPlain} before multiplying, dividing, adding, or subtracting.`;
    }
    if (isTieBreakerLtoR && siblingRightOp) {
        if (redexNode.op === '/' && siblingRightOp.op === '*') {
            return `Left-to-Right Tie-Breaker! Division and multiplication have equal priority, so compute ${subExprPlain} on the left BEFORE ×.`;
        }
        if (redexNode.op === '-' && siblingRightOp.op === '+') {
            return `Left-to-Right Tie-Breaker! Subtraction and addition have equal priority, so compute ${subExprPlain} on the left BEFORE +.`;
        }
        return `Work strictly left to right across equal-priority operations: evaluate ${subExprPlain} first (${subResultPlain}).`;
    }
    if (redexNode.op === '*' || redexNode.op === '/') {
        const opName = redexNode.op === '*' ? 'Multiply' : 'Divide';
        return `${opName} ${subExprPlain} before addition or subtraction.`;
    }
    const addSubName = redexNode.op === '+' ? 'Add' : 'Subtract';
    return `${addSubName} ${subExprPlain} to narrow the funnel.`;
}

function buildExpandedPowerPreviewTex(expNode, subExprTex, subResultTex) {
    const expCount = expNode.exponent.frac.n;
    if (expCount === 0) {
        return `${subExprTex} = 1`;
    }
    if (expCount === 1) {
        return `${subExprTex} = ${subResultTex}`;
    }
    const rawBaseTex = astToLatex(expNode.base, {});
    const needsWrap = expNode.base.frac.n < 0 || (expNode.base.frac.d !== 1 && expNode.base.displayMode !== 'decimal');
    const factorTex = needsWrap ? `\\left(${rawBaseTex}\\right)` : rawBaseTex;
    const repeatedList = [];
    for (let repIdx = 0; repIdx < Math.min(expCount, 5); repIdx++) {
        repeatedList.push(factorTex);
    }
    return repeatedList.join(' \\times ');
}

function buildFunnelAnimationFrames(currentAst, redexInfo, resultLiteral, subExprTex, subResultTex) {
    const { redexNode, enclosingGroupInfo } = redexInfo;
    const groupCollapsesDirectly = Boolean(
        enclosingGroupInfo &&
        enclosingGroupInfo.containerNode.type === 'group' &&
        enclosingGroupInfo.containerNode.child.id === redexNode.id
    );
    const unaryMinusParent = !groupCollapsesDirectly
        ? findDirectUnaryMinusParent(currentAst, redexNode.id)
        : null;

    let morphTargetNode = redexNode;
    let collapsedTex = subResultTex;
    if (groupCollapsesDirectly) {
        morphTargetNode = enclosingGroupInfo.containerNode;
    } else if (unaryMinusParent) {
        morphTargetNode = unaryMinusParent;
        const negatedFrac = resultLiteral.frac.neg();
        collapsedTex = formatNumberTex(negatedFrac, resultLiteral.displayMode);
    }

    const cleanMorphTex = astToLatex(morphTargetNode, {});
    const frame1 = astToLatex(currentAst, {
        htmlIdMode: true,
        activeTargetId: morphTargetNode.id,
        activeReplacementTex: `\\textcolor{#4f46e5}{\\underline{${cleanMorphTex}}}`
    });

    let inlineMiddleTex = `\\textcolor{#4f46e5}{${subExprTex} = ${subResultTex}}`;
    if (redexNode.type === 'exp') {
        const expandedTex = buildExpandedPowerPreviewTex(redexNode, subExprTex, subResultTex);
        inlineMiddleTex = unaryMinusParent
            ? `-\\left(\\textcolor{#4f46e5}{${expandedTex}}\\right)`
            : `\\textcolor{#4f46e5}{${expandedTex}}`;
    }

    const frame2 = astToLatex(currentAst, {
        htmlIdMode: true,
        activeTargetId: morphTargetNode.id,
        activeReplacementTex: inlineMiddleTex
    });

    const sentinelNode = {
        id: '__active_sentinel__',
        type: 'literal',
        frac: unaryMinusParent ? resultLiteral.frac.neg() : resultLiteral.frac,
        displayMode: resultLiteral.displayMode
    };
    const astAfterSentinel = replaceAstNodeById(currentAst, morphTargetNode.id, sentinelNode);
    const frame3 = astToLatex(astAfterSentinel, {
        htmlIdMode: true,
        activeTargetId: '__active_sentinel__',
        activeReplacementTex: `\\mathbf{${collapsedTex}}`
    });

    const frameCaptions = [
        `Target (${redexInfo.badgeLabel}): highlight ${astToPlainString(redexNode)}.`,
        redexNode.type === 'exp'
            ? `Expand power: ${astToPlainString(redexNode)} = ${formatNumberPlain(resultLiteral.frac, resultLiteral.displayMode)}.`
            : `Compute ${astToPlainString(redexNode)} = ${formatNumberPlain(resultLiteral.frac, resultLiteral.displayMode)}.`,
        `Collapse into ${collapsedTex} and bring down the remaining terms.`
    ];

    return { animationFrames: [frame1, frame2, frame3], frameCaptions };
}

function buildDiagnosticMeta(currentAst, redexInfo, resultFrac) {
    const { redexNode, siblingRightOp } = redexInfo;
    const meta = {
        redexId: redexNode.id,
        redexOp: redexNode.op || redexNode.type,
        subResultFrac: resultFrac,
        currentAstBefore: currentAst
    };

    if (redexNode.type === 'exp') {
        meta.baseFrac = redexNode.base.frac;
        meta.exponentInt = redexNode.exponent.frac.n;
    }
    if (siblingRightOp && siblingRightOp.right.type === 'literal') {
        meta.tieLeftFrac = redexNode.left.frac;
        meta.tieMidFrac = redexNode.right.frac;
        meta.tieRightFrac = siblingRightOp.right.frac;
        meta.siblingOp = siblingRightOp.op;
        meta.siblingParentId = siblingRightOp.id;
    }
    return meta;
}

/**
 * Builds a complete multi-step PEMDAS/GEMS funnel problemSpec from a parsed AST root.
 */
export function buildPemdasProblemFromAst(astRoot, modeKey = 'custom', metadata = {}) {
    if (!astRoot || astRoot.type === 'literal') {
        throw new Error('Enter an expression with at least one operation (for example, (7 - 3)^2 + 8 / 2).');
    }

    const finalFrac = evaluateAstExact(astRoot);
    const initialPlain = astToPlainString(astRoot);
    const initialTex = astToLatex(astRoot, {});

    let currentAst = astRoot;
    let synthIdCounter = 500;
    const nextSynthId = () => {
        synthIdCounter++;
        return `s${synthIdCounter}`;
    };

    const steps = [];
    let safetyStepCount = 0;

    while (currentAst.type !== 'literal' && safetyStepCount < 25) {
        safetyStepCount++;
        const redexInfo = resolveNextRedexInScope(currentAst, null);
        if (!redexInfo) {
            break;
        }

        const { redexNode } = redexInfo;
        const subResultFrac = evaluateAstExact(redexNode);
        const childA = redexNode.left || redexNode.base || redexNode.num;
        const childB = redexNode.right || redexNode.exponent || redexNode.den;
        const resultMode = resolveResultDisplayMode(childA, childB, subResultFrac);

        const resultLiteral = {
            id: nextSynthId(),
            type: 'literal',
            frac: subResultFrac,
            displayMode: resultMode
        };

        const subExprPlain = astToPlainString(redexNode);
        const subExprTex = astToLatex(redexNode, {});
        const subResultPlain = formatNumberPlain(subResultFrac, resultMode);
        const subResultTex = formatNumberTex(subResultFrac, resultMode);
        const beforeRowTex = astToLatex(currentAst, { underlineTargetId: redexNode.id });

        const rawReplaced = replaceAstNodeById(currentAst, redexNode.id, resultLiteral);
        const nextAst = normalizeParsedAst(rawReplaced, nextSynthId, { collapseRationalLiterals: true });
        const afterRowTex = astToLatex(nextAst, {});
        const afterRowPlain = astToPlainString(nextAst);

        const acceptedScalars = buildAcceptedScalarStrings(subResultFrac, resultMode);
        const acceptedInputs = Array.from(new Set([...acceptedScalars, afterRowPlain]));
        const animBundle = buildFunnelAnimationFrames(
            currentAst,
            redexInfo,
            resultLiteral,
            subExprTex,
            subResultTex
        );

        steps.push({
            stepNumber: steps.length + 1,
            type: redexInfo.stepType,
            ruleTier: redexInfo.ruleTier,
            isTieBreakerLtoR: redexInfo.isTieBreakerLtoR,
            badgeLabel: redexInfo.badgeLabel,
            description: buildStepDescription(redexInfo, subExprPlain, subResultPlain),
            subExprTex,
            subResultTex,
            beforeRowTex,
            afterRowTex,
            expectedInput: subResultPlain,
            acceptedInputs,
            expectedNextAst: nextAst,
            animationFrames: animBundle.animationFrames,
            frameCaptions: animBundle.frameCaptions,
            diagnosticMeta: buildDiagnosticMeta(currentAst, redexInfo, subResultFrac)
        });

        currentAst = nextAst;
    }

    const finalMode = currentAst.displayMode || 'auto';
    const finalExpected = formatNumberPlain(finalFrac, finalMode);
    const finalTex = formatNumberTex(finalFrac, finalMode);
    const acceptedFinalAnswers = buildAcceptedScalarStrings(finalFrac, finalMode);

    return {
        modeKey,
        category: 'pemdas_funnel',
        promptTitle: metadata.promptTitle || 'Evaluate Step-by-Step (PEMDAS / GEMS Funnel)',
        verbalPrompt: metadata.verbalPrompt || '',
        initialPlain,
        initialTex,
        finalExpected,
        finalTex,
        acceptedFinalAnswers,
        steps
    };
}

/**
 * Parses and validates a custom expression string into a PEMDAS funnel problemSpec.
 * Fails fast with descriptive Error on empty strings, unmatched brackets, 0^0, or division by zero.
 */
export function parseCustomPemdasProblem(rawInput) {
    const astRoot = parseExpression(rawInput);
    evaluateAstExact(astRoot);
    return buildPemdasProblemFromAst(astRoot, 'custom', {
        promptTitle: 'Custom Expression (PEMDAS / GEMS Funnel)'
    });
}

function formatBaseFactorPlain(baseFrac, displayMode) {
    const rawStr = formatNumberPlain(baseFrac, displayMode);
    const needsParens = baseFrac.n < 0 || (baseFrac.d !== 1 && displayMode !== 'decimal');
    return needsParens ? `(${rawStr})` : rawStr;
}

function formatBaseFactorTex(baseFrac, displayMode) {
    const rawTex = formatNumberTex(baseFrac, displayMode);
    const needsParens = baseFrac.n < 0 || (baseFrac.d !== 1 && displayMode !== 'decimal');
    return needsParens ? `\\left(${rawTex}\\right)` : rawTex;
}

/**
 * Builds a 2-step Exponents Foundations drill problem (Expand Power -> Evaluate Power).
 */
export function buildExponentDrillProblem(baseFrac, exponentInt, displayMode = 'int') {
    const finalFrac = powFraction(baseFrac, exponentInt);
    const resultMode = displayMode === 'decimal' && getTerminatingDecimalScale(finalFrac.d) !== null
        ? 'decimal'
        : finalFrac.d === 1 ? 'int' : 'fraction';

    const basePlain = formatBaseFactorPlain(baseFrac, displayMode);
    const baseTex = formatBaseFactorTex(baseFrac, displayMode);
    const initialPlain = `${basePlain}^${exponentInt}`;
    const initialTex = `{${baseTex}}^{${exponentInt}}`;
    const finalExpected = formatNumberPlain(finalFrac, resultMode);
    const finalTex = formatNumberTex(finalFrac, resultMode);
    const acceptedFinalAnswers = buildAcceptedScalarStrings(finalFrac, resultMode);

    let step1Expected = finalExpected;
    let step1Tex = finalTex;
    let step1Desc = exponentInt === 0
        ? `Apply the Zero-Exponent Rule: any non-zero number raised to the 0 power equals 1.`
        : `Apply the First-Power Rule: a base raised to the 1st power equals the base itself (${basePlain}).`;

    if (exponentInt >= 2) {
        const plainFactors = [];
        const texFactors = [];
        const rawFactorTex = formatNumberTex(baseFrac, displayMode);
        const factorTexWrapped = baseFrac.n < 0 ? `\\left(${rawFactorTex}\\right)` : rawFactorTex;
        for (let factorIdx = 0; factorIdx < exponentInt; factorIdx++) {
            plainFactors.push(basePlain);
            texFactors.push(factorTexWrapped);
        }
        step1Expected = plainFactors.join(' * ');
        step1Tex = texFactors.join(' \\times ');
        step1Desc = `Write ${initialPlain} as repeated multiplication (${exponentInt} copies of ${basePlain}).`;
    }

    const expectedExpandAst = parseExpression(step1Expected);
    const step1Frames = [
        `\\htmlId{active}{\\textcolor{#4f46e5}{\\underline{${initialTex}}}}`,
        `\\htmlId{active}{\\textcolor{#4f46e5}{${step1Tex}}}`,
        `\\htmlId{active}{\\mathbf{${step1Tex}}}`
    ];
    const step2Frames = [
        `\\htmlId{active}{\\textcolor{#4f46e5}{\\underline{${step1Tex}}}}`,
        `\\htmlId{active}{\\textcolor{#4f46e5}{${step1Tex} = ${finalTex}}}`,
        `\\htmlId{active}{\\mathbf{${finalTex}}}`
    ];

    const steps = [
        {
            stepNumber: 1,
            type: 'expand_power',
            ruleTier: 'E',
            isTieBreakerLtoR: false,
            badgeLabel: 'Expand Power',
            description: step1Desc,
            subExprTex: initialTex,
            subResultTex: step1Tex,
            beforeRowTex: `\\textcolor{#4f46e5}{\\underline{${initialTex}}}`,
            afterRowTex: step1Tex,
            expectedInput: step1Expected,
            acceptedInputs: [step1Expected],
            expectedNextAst: expectedExpandAst,
            animationFrames: step1Frames,
            frameCaptions: [
                `Identify base ${basePlain} and exponent ${exponentInt}.`,
                exponentInt >= 2
                    ? `Expand into ${exponentInt} factors multiplied together.`
                    : `Apply the exponent identity directly.`,
                `Expanded form: ${step1Expected}.`
            ],
            diagnosticMeta: {
                baseFrac,
                exponentInt,
                baseDisplayMode: displayMode,
                subResultFrac: finalFrac
            }
        },
        {
            stepNumber: 2,
            type: 'evaluate_power',
            ruleTier: 'E',
            isTieBreakerLtoR: false,
            badgeLabel: 'Evaluate Power',
            description: `Multiply the expanded factors to find the exact value of ${initialPlain}.`,
            subExprTex: step1Tex,
            subResultTex: finalTex,
            beforeRowTex: `\\textcolor{#4f46e5}{\\underline{${step1Tex}}}`,
            afterRowTex: finalTex,
            expectedInput: finalExpected,
            acceptedInputs: acceptedFinalAnswers,
            expectedNextAst: parseExpression(finalExpected),
            animationFrames: step2Frames,
            frameCaptions: [
                `Start from the expanded product.`,
                `Multiply step by step using exact arithmetic.`,
                `Final evaluated power: ${finalExpected}.`
            ],
            diagnosticMeta: {
                baseFrac,
                exponentInt,
                baseDisplayMode: displayMode,
                subResultFrac: finalFrac
            }
        }
    ];

    return {
        modeKey: 'exponents_drill',
        category: 'exponents_drill',
        promptTitle: 'Exponents Foundations: Expand & Evaluate',
        verbalPrompt: '',
        initialPlain,
        initialTex,
        finalExpected,
        finalTex,
        acceptedFinalAnswers,
        steps
    };
}

const VERBAL_TEMPLATES = [
    {
        id: 'mul_sum',
        buildParams: () => ({ termA: randomIntInclusive(4, 12), termB: randomIntInclusive(3, 9), outerC: randomIntInclusive(2, 6) }),
        buildSpec: ({ termA, termB, outerC }) => ({
            phrase: `Multiply the sum of ${termA} and ${termB} by ${outerC}`,
            innerPhrase: `the sum of ${termA} and ${termB}`,
            innerPlain: `${termA} + ${termB}`,
            fullPlain: `(${termA} + ${termB}) * ${outerC}`,
            ungroupedTrapPlain: `${termA} + ${termB} * ${outerC}`,
            outerTier: 'MD',
            allowCommutative: true
        })
    },
    {
        id: 'sub_then_div',
        buildParams: () => {
            const divisorC = randomIntInclusive(2, 6);
            const quotVal = randomIntInclusive(3, 8);
            const subB = randomIntInclusive(3, 9);
            return { termA: divisorC * quotVal + subB, termB: subB, outerC: divisorC };
        },
        buildSpec: ({ termA, termB, outerC }) => ({
            phrase: `Subtract ${termB} from ${termA}, then divide by ${outerC}`,
            innerPhrase: `subtract ${termB} from ${termA}`,
            innerPlain: `${termA} - ${termB}`,
            fullPlain: `(${termA} - ${termB}) / ${outerC}`,
            ungroupedTrapPlain: `${termA} - ${termB} / ${outerC}`,
            outerTier: 'MD',
            allowCommutative: false
        })
    },
    {
        id: 'add_to_quotient',
        buildParams: () => {
            const divB = randomIntInclusive(2, 6);
            const quotVal = randomIntInclusive(3, 9);
            return { termA: divB * quotVal, termB: divB, outerC: randomIntInclusive(4, 15) };
        },
        buildSpec: ({ termA, termB, outerC }) => ({
            phrase: `Add ${outerC} to the quotient of ${termA} and ${termB}`,
            innerPhrase: `the quotient of ${termA} and ${termB}`,
            innerPlain: `${termA} / ${termB}`,
            fullPlain: `(${termA} / ${termB}) + ${outerC}`,
            ungroupedTrapPlain: null,
            outerTier: 'AS',
            allowCommutative: true
        })
    },
    {
        id: 'double_diff',
        buildParams: () => {
            const termB = randomIntInclusive(4, 11);
            return { termA: termB + randomIntInclusive(4, 12), termB, outerC: 2 };
        },
        buildSpec: ({ termA, termB }) => ({
            phrase: `Double the difference between ${termA} and ${termB}`,
            innerPhrase: `the difference between ${termA} and ${termB}`,
            innerPlain: `${termA} - ${termB}`,
            fullPlain: `2 * (${termA} - ${termB})`,
            ungroupedTrapPlain: `2 * ${termA} - ${termB}`,
            outerTier: 'MD',
            allowCommutative: true
        })
    },
    {
        id: 'div_by_sum',
        buildParams: () => {
            const termA = randomIntInclusive(2, 6);
            const termB = randomIntInclusive(2, 6);
            const quotVal = randomIntInclusive(2, 7);
            return { termA, termB, outerC: (termA + termB) * quotVal };
        },
        buildSpec: ({ termA, termB, outerC }) => ({
            phrase: `Divide ${outerC} by the sum of ${termA} and ${termB}`,
            innerPhrase: `the sum of ${termA} and ${termB}`,
            innerPlain: `${termA} + ${termB}`,
            fullPlain: `${outerC} / (${termA} + ${termB})`,
            ungroupedTrapPlain: `${outerC} / ${termA} + ${termB}`,
            outerTier: 'MD',
            allowCommutative: false
        })
    },
    {
        id: 'sub_prod_from',
        buildParams: () => {
            const termA = randomIntInclusive(3, 7);
            const termB = randomIntInclusive(2, 5);
            return { termA, termB, outerC: termA * termB + randomIntInclusive(5, 18) };
        },
        buildSpec: ({ termA, termB, outerC }) => ({
            phrase: `Subtract the product of ${termA} and ${termB} from ${outerC}`,
            innerPhrase: `the product of ${termA} and ${termB}`,
            innerPlain: `${termA} * ${termB}`,
            fullPlain: `${outerC} - (${termA} * ${termB})`,
            ungroupedTrapPlain: null,
            outerTier: 'AS',
            allowCommutative: true
        })
    },
    {
        id: 'add_then_mul',
        buildParams: () => ({ termA: randomIntInclusive(3, 10), termB: randomIntInclusive(4, 11), outerC: randomIntInclusive(2, 5) }),
        buildSpec: ({ termA, termB, outerC }) => ({
            phrase: `Add ${termA} and ${termB}, then multiply the result by ${outerC}`,
            innerPhrase: `add ${termA} and ${termB}`,
            innerPlain: `${termA} + ${termB}`,
            fullPlain: `(${termA} + ${termB}) * ${outerC}`,
            ungroupedTrapPlain: `${termA} + ${termB} * ${outerC}`,
            outerTier: 'MD',
            allowCommutative: true
        })
    },
    {
        id: 'triple_sum',
        buildParams: () => ({ termA: randomIntInclusive(3, 9), termB: randomIntInclusive(4, 10), outerC: 3 }),
        buildSpec: ({ termA, termB }) => ({
            phrase: `Triple the sum of ${termA} and ${termB}`,
            innerPhrase: `the sum of ${termA} and ${termB}`,
            innerPlain: `${termA} + ${termB}`,
            fullPlain: `3 * (${termA} + ${termB})`,
            ungroupedTrapPlain: `3 * ${termA} + ${termB}`,
            outerTier: 'MD',
            allowCommutative: true
        })
    },
    {
        id: 'sub_sum_from',
        buildParams: () => {
            const termA = randomIntInclusive(4, 11);
            const termB = randomIntInclusive(3, 9);
            return { termA, termB, outerC: termA + termB + randomIntInclusive(4, 15) };
        },
        buildSpec: ({ termA, termB, outerC }) => ({
            phrase: `Subtract the sum of ${termA} and ${termB} from ${outerC}`,
            innerPhrase: `the sum of ${termA} and ${termB}`,
            innerPlain: `${termA} + ${termB}`,
            fullPlain: `${outerC} - (${termA} + ${termB})`,
            ungroupedTrapPlain: `${outerC} - ${termA} + ${termB}`,
            outerTier: 'AS',
            allowCommutative: true
        })
    },
    {
        id: 'quot_of_diff',
        buildParams: () => {
            const outerC = randomIntInclusive(2, 6);
            const quotVal = randomIntInclusive(2, 8);
            const termB = randomIntInclusive(3, 10);
            return { termA: outerC * quotVal + termB, termB, outerC };
        },
        buildSpec: ({ termA, termB, outerC }) => ({
            phrase: `Find the quotient when the difference of ${termA} and ${termB} is divided by ${outerC}`,
            innerPhrase: `the difference of ${termA} and ${termB}`,
            innerPlain: `${termA} - ${termB}`,
            fullPlain: `(${termA} - ${termB}) / ${outerC}`,
            ungroupedTrapPlain: `${termA} - ${termB} / ${outerC}`,
            outerTier: 'MD',
            allowCommutative: false
        })
    },
    {
        id: 'mul_by_diff',
        buildParams: () => {
            const termB = randomIntInclusive(3, 9);
            return { termA: termB + randomIntInclusive(3, 9), termB, outerC: randomIntInclusive(3, 7) };
        },
        buildSpec: ({ termA, termB, outerC }) => ({
            phrase: `Multiply ${outerC} by the difference between ${termA} and ${termB}`,
            innerPhrase: `the difference between ${termA} and ${termB}`,
            innerPlain: `${termA} - ${termB}`,
            fullPlain: `${outerC} * (${termA} - ${termB})`,
            ungroupedTrapPlain: `${outerC} * ${termA} - ${termB}`,
            outerTier: 'MD',
            allowCommutative: true
        })
    },
    {
        id: 'add_prod_to',
        buildParams: () => ({ termA: randomIntInclusive(3, 8), termB: randomIntInclusive(2, 6), outerC: randomIntInclusive(5, 16) }),
        buildSpec: ({ termA, termB, outerC }) => ({
            phrase: `Add the product of ${termA} and ${termB} to ${outerC}`,
            innerPhrase: `the product of ${termA} and ${termB}`,
            innerPlain: `${termA} * ${termB}`,
            fullPlain: `${outerC} + (${termA} * ${termB})`,
            ungroupedTrapPlain: null,
            outerTier: 'AS',
            allowCommutative: true
        })
    }
];

/**
 * Builds a 3-step Verbal-to-Expression Translator problemSpec (5.OA.A.2).
 */
export function buildVerbalTranslateProblem(templateId = null, explicitParams = null) {
    const chosenTemplate = templateId
        ? VERBAL_TEMPLATES.find((tplItem) => tplItem.id === templateId) || VERBAL_TEMPLATES[0]
        : pickRandomItem(VERBAL_TEMPLATES);
    const chosenParams = explicitParams || chosenTemplate.buildParams();
    const tplData = chosenTemplate.buildSpec(chosenParams);

    const innerAst = parseExpression(tplData.innerPlain, { collapseRationalLiterals: false });
    const fullAst = parseExpression(tplData.fullPlain, { collapseRationalLiterals: false });
    const innerValueFrac = evaluateAstExact(innerAst);
    const finalFrac = evaluateAstExact(fullAst);

    const innerTex = astToLatex(innerAst, {});
    const fullTex = astToLatex(fullAst, {});
    const innerValueStr = formatNumberPlain(innerValueFrac, 'int');
    const finalExpected = formatNumberPlain(finalFrac, 'int');
    const finalTex = formatNumberTex(finalFrac, 'int');
    const promptTex = `\\text{"${tplData.phrase}"}`;

    const steps = [
        {
            stepNumber: 1,
            type: 'inner_group',
            ruleTier: 'G',
            isTieBreakerLtoR: false,
            badgeLabel: 'Inner Phrase',
            description: `Step 1: Write the numerical expression for "${tplData.innerPhrase}" (do not just write ${innerValueStr}).`,
            subExprTex: `\\text{${tplData.innerPhrase}}`,
            subResultTex: innerTex,
            beforeRowTex: `\\textcolor{#4f46e5}{\\underline{\\text{${tplData.innerPhrase}}}}`,
            afterRowTex: `\\left(${innerTex}\\right)`,
            expectedInput: tplData.innerPlain,
            acceptedInputs: [tplData.innerPlain, `(${tplData.innerPlain})`],
            expectedNextAst: innerAst,
            animationFrames: [
                `\\htmlId{active}{\\textcolor{#4f46e5}{\\underline{\\text{${tplData.innerPhrase}}}}}`,
                `\\htmlId{active}{\\textcolor{#4f46e5}{${innerTex}}}`,
                `\\htmlId{active}{\\mathbf{\\left(${innerTex}\\right)}}`
            ],
            frameCaptions: [
                `Locate the inner operation phrase: "${tplData.innerPhrase}".`,
                `Translate words into symbols: ${tplData.innerPlain}.`,
                `Group the inner phrase: (${tplData.innerPlain}).`
            ],
            diagnosticMeta: {
                subResultFrac: innerValueFrac,
                allowCommutative: tplData.allowCommutative
            }
        },
        {
            stepNumber: 2,
            type: 'full_expression',
            ruleTier: tplData.outerTier,
            isTieBreakerLtoR: false,
            badgeLabel: 'Full Expression',
            description: `Step 2: Write the complete numerical expression for "${tplData.phrase}" using parentheses where needed.`,
            subExprTex: fullTex,
            subResultTex: fullTex,
            beforeRowTex: `\\left(${innerTex}\\right) \\rightarrow \\textcolor{#4f46e5}{\\underline{\\text{Full Expression}}}`,
            afterRowTex: fullTex,
            expectedInput: tplData.fullPlain,
            acceptedInputs: [tplData.fullPlain],
            expectedNextAst: fullAst,
            animationFrames: [
                `\\htmlId{tok_inner}{\\left(${innerTex}\\right)} \\; \\htmlId{active}{\\textcolor{#4f46e5}{\\text{+ outer operation}}}`,
                `\\htmlId{active}{\\textcolor{#4f46e5}{${fullTex}}}`,
                `\\htmlId{active}{\\mathbf{${fullTex}}}`
            ],
            frameCaptions: [
                `Start with your grouped inner expression (${tplData.innerPlain}).`,
                `Attach the outer operation from "${tplData.phrase}".`,
                `Complete parenthesized expression: ${tplData.fullPlain}.`
            ],
            diagnosticMeta: {
                subResultFrac: finalFrac,
                allowCommutative: tplData.allowCommutative,
                ungroupedTrapPlain: tplData.ungroupedTrapPlain
            }
        },
        {
            stepNumber: 3,
            type: 'evaluate_expression',
            ruleTier: tplData.outerTier,
            isTieBreakerLtoR: false,
            badgeLabel: 'Evaluate Value',
            description: `Step 3: Evaluate ${tplData.fullPlain} to find its final value.`,
            subExprTex: fullTex,
            subResultTex: finalTex,
            beforeRowTex: `\\textcolor{#4f46e5}{\\underline{${fullTex}}}`,
            afterRowTex: finalTex,
            expectedInput: finalExpected,
            acceptedInputs: [finalExpected],
            expectedNextAst: parseExpression(finalExpected),
            animationFrames: [
                `\\htmlId{active}{\\textcolor{#4f46e5}{\\underline{${fullTex}}}}`,
                `\\htmlId{active}{\\textcolor{#4f46e5}{${innerValueStr} \\rightarrow ${finalTex}}}`,
                `\\htmlId{active}{\\mathbf{${finalTex}}}`
            ],
            frameCaptions: [
                `Evaluate the grouped part (${tplData.innerPlain}) = ${innerValueStr} first.`,
                `Apply the outer operation to ${innerValueStr}.`,
                `Final value: ${finalExpected}.`
            ],
            diagnosticMeta: {
                subResultFrac: finalFrac
            }
        }
    ];

    return {
        modeKey: 'verbal_translate',
        category: 'verbal_translate',
        promptTitle: 'Translate Words to a Numerical Expression (5.OA.A.2)',
        verbalPrompt: tplData.phrase,
        initialPlain: tplData.phrase,
        initialTex: promptTex,
        finalExpected,
        finalTex,
        acceptedFinalAnswers: [finalExpected],
        steps
    };
}

function generateLevel1ExpressionString(allowNegatives) {
    const variantIdx = randomIntInclusive(1, 5);
    if (variantIdx === 1) {
        const divisor = randomIntInclusive(2, 6);
        const quot = randomIntInclusive(3, 7);
        const mult = randomIntInclusive(2, 5);
        const innerB = randomIntInclusive(2, 8);
        const innerA = innerB + randomIntInclusive(2, 9);
        return `${divisor * quot} / ${divisor} * ${mult} + (${innerA} - ${innerB})`;
    }
    if (variantIdx === 2) {
        const midSub = randomIntInclusive(4, 10);
        const rightAdd = randomIntInclusive(3, 9);
        const leftStart = allowNegatives ? randomIntInclusive(5, 18) : midSub + randomIntInclusive(5, 14);
        const factor = randomIntInclusive(2, 4);
        return `${leftStart} - ${midSub} + (${rightAdd} * ${factor})`;
    }
    if (variantIdx === 3) {
        const innerA = randomIntInclusive(3, 9);
        const innerB = randomIntInclusive(2, 7);
        const divisor = randomIntInclusive(2, 5);
        const sumMult = (innerA + innerB) * divisor;
        const multRight = randomIntInclusive(2, 4);
        return `${sumMult} / (${innerA} + ${innerB}) * ${multRight}`;
    }
    if (variantIdx === 4) {
        const subB = randomIntInclusive(4, 9);
        const subA = subB + randomIntInclusive(6, 12);
        const addC = randomIntInclusive(3, 8);
        return `${subA} - ${subB} + ${addC}`;
    }
    const divB = randomIntInclusive(2, 5);
    const quot = randomIntInclusive(3, 6);
    const multC = randomIntInclusive(2, 4);
    const innerSumA = randomIntInclusive(2, 6);
    const innerSumB = randomIntInclusive(2, 6);
    return `(${innerSumA} + ${innerSumB}) + ${divB * quot} / ${divB} * ${multC}`;
}

function generateLevel2ExpressionString(allowNegatives) {
    const variantIdx = randomIntInclusive(1, 4);
    if (variantIdx === 1) {
        const innerA = randomIntInclusive(2, 6);
        const innerB = randomIntInclusive(2, 5);
        const multE = randomIntInclusive(2, 3);
        const prod = (innerA + innerB) * multE;
        const outerLeft = allowNegatives ? prod + randomIntInclusive(-5, 8) : prod + randomIntInclusive(3, 10);
        const leadMult = randomIntInclusive(2, 4);
        return `${leadMult} * [${outerLeft} - (${innerA} + ${innerB}) * ${multE}]`;
    }
    if (variantIdx === 2) {
        const innerB = randomIntInclusive(2, 6);
        const innerA = innerB + randomIntInclusive(2, 6);
        const diff = innerA - innerB;
        const multD = randomIntInclusive(2, 4);
        const divE = randomIntInclusive(2, 5);
        const targetBracket = divE * randomIntInclusive(4, 8);
        const addLeft = Math.max(2, targetBracket - diff * multD);
        const adjustedTotal = addLeft + diff * multD;
        const cleanDiv = Fraction.gcd(adjustedTotal, divE) > 1 ? Fraction.gcd(adjustedTotal, divE) : 1;
        return `[${addLeft} + (${innerA} - ${innerB}) * ${multD}] / ${cleanDiv === 1 ? 1 : cleanDiv} + 4`;
    }
    if (variantIdx === 3) {
        const divC = randomIntInclusive(2, 5);
        const quot = randomIntInclusive(2, 5);
        const partA = randomIntInclusive(2, divC * quot - 1);
        const partB = divC * quot - partA;
        const addD = randomIntInclusive(2, 6);
        const multE = randomIntInclusive(2, 4);
        return `[(${partA} + ${partB}) / ${divC} + ${addD}] * ${multE}`;
    }
    const innerA = randomIntInclusive(6, 12);
    const innerB = randomIntInclusive(2, 5);
    const multC = randomIntInclusive(2, 3);
    const addOuter = randomIntInclusive(5, 14);
    return `${addOuter} + [(${innerA} - ${innerB}) * ${multC} + 4]`;
}

function generateLevel3ExpressionString() {
    const variantIdx = randomIntInclusive(1, 4);
    if (variantIdx === 1) {
        const baseDiff = randomIntInclusive(2, 5);
        const innerB = randomIntInclusive(2, 6);
        const innerA = innerB + baseDiff;
        const divBase = randomIntInclusive(2, 3);
        const divSq = divBase ** 2;
        const quot = randomIntInclusive(2, 4);
        const multRight = randomIntInclusive(2, 5);
        return `(${innerA} - ${innerB})^2 + ${divSq * quot} / ${divBase}^2 * ${multRight}`;
    }
    if (variantIdx === 2) {
        const sqBase = randomIntInclusive(4, 6);
        const innerA = randomIntInclusive(2, 5);
        const innerB = randomIntInclusive(2, 5);
        const cubeBase = randomIntInclusive(2, 3);
        return `[${sqBase}^2 - (${innerA} + ${innerB})] * 2 + ${cubeBase}^3`;
    }
    if (variantIdx === 3) {
        const sumVal = randomIntInclusive(2, 3);
        const partA = 1;
        const partB = sumVal - 1;
        const cubeVal = sumVal ** 3;
        const sqRight = randomIntInclusive(2, 4);
        return `(${partA} + ${partB})^3 * 2 + ${sqRight}^2`;
    }
    const twoPow = randomIntInclusive(3, 4);
    const powVal = 2 ** twoPow;
    const innerA = randomIntInclusive(3, 6);
    const innerB = randomIntInclusive(1, 2);
    return `${powVal * 2} / 2^${twoPow} * (${innerA} - ${innerB})^2`;
}

function generateLevel4ExpressionString(allowNegatives) {
    const rationalTemplates = [
        '\\frac{5^2 - 9}{2^3} + (1/2)^2 * 12',
        '\\frac{4^2 + 2}{3^2} + (2/3)^2 * 9',
        '\\frac{6^2 - 12}{2^3} + (1/3)^2 * 18',
        '0.3^2 + 0.2 * (8 - 3)',
        '0.5^2 * 12 + \\frac{3^2 + 3}{4}',
        '(2/3)^3 * 27 - \\frac{4^2 - 4}{6}'
    ];
    const signedTemplates = [
        '(-3)^2 - \\frac{5^2 - 9}{2^2} + (-2)^3',
        '-3^2 + (8 - 3) * 4 - (-2)^2',
        '\\frac{3^2 - 21}{4} + (1/2)^2 * (-8)',
        '(-2)^3 + 0.5^2 * 16 - 6'
    ];
    const activePool = allowNegatives
        ? [...rationalTemplates, ...signedTemplates]
        : rationalTemplates;
    return pickRandomItem(activePool);
}

function generateRandomExponentDrill(allowNegatives) {
    const drillCandidates = [
        { frac: new Fraction(2, 1), exp: 5, mode: 'int' },
        { frac: new Fraction(3, 1), exp: 4, mode: 'int' },
        { frac: new Fraction(4, 1), exp: 3, mode: 'int' },
        { frac: new Fraction(5, 1), exp: 3, mode: 'int' },
        { frac: new Fraction(3, 10), exp: 2, mode: 'decimal' },
        { frac: new Fraction(4, 10), exp: 2, mode: 'decimal' },
        { frac: new Fraction(2, 10), exp: 3, mode: 'decimal' },
        { frac: new Fraction(5, 10), exp: 2, mode: 'decimal' },
        { frac: new Fraction(2, 3), exp: 3, mode: 'fraction' },
        { frac: new Fraction(1, 2), exp: 3, mode: 'fraction' },
        { frac: new Fraction(3, 4), exp: 2, mode: 'fraction' },
        { frac: new Fraction(7, 1), exp: 0, mode: 'int' },
        { frac: new Fraction(12, 1), exp: 0, mode: 'int' },
        { frac: new Fraction(9, 1), exp: 1, mode: 'int' }
    ];
    if (allowNegatives) {
        drillCandidates.push(
            { frac: new Fraction(-3, 1), exp: 2, mode: 'int' },
            { frac: new Fraction(-2, 1), exp: 3, mode: 'int' },
            { frac: new Fraction(-1, 2), exp: 3, mode: 'fraction' }
        );
    }
    const chosen = pickRandomItem(drillCandidates);
    return buildExponentDrillProblem(chosen.frac, chosen.exp, chosen.mode);
}

function hasNegativeOrFractionalStep(problemSpec) {
    for (const stepItem of problemSpec.steps) {
        const stepFrac = stepItem.diagnosticMeta && stepItem.diagnosticMeta.subResultFrac;
        if (stepFrac && (stepFrac.n < 0 || stepFrac.d !== 1)) {
            return true;
        }
    }
    return false;
}

/**
 * Generates a randomized problemSpec for any of the 6 Order of Operations modes.
 */
export function generatePemdasProblem(modeKey = 'level1', options = { allowNegatives: false }) {
    const allowNegatives = Boolean(options && options.allowNegatives);

    if (modeKey === 'exponents_drill') {
        return generateRandomExponentDrill(allowNegatives);
    }
    if (modeKey === 'verbal_translate') {
        return buildVerbalTranslateProblem();
    }

    for (let attemptIdx = 0; attemptIdx < MAX_GENERATION_ATTEMPTS; attemptIdx++) {
        let exprString = '';
        if (modeKey === 'level2') {
            exprString = generateLevel2ExpressionString(allowNegatives);
        } else if (modeKey === 'level3') {
            exprString = generateLevel3ExpressionString();
        } else if (modeKey === 'level4') {
            exprString = generateLevel4ExpressionString(allowNegatives);
        } else {
            exprString = generateLevel1ExpressionString(allowNegatives);
        }

        const parsedAst = parseExpression(exprString);
        const builtSpec = buildPemdasProblemFromAst(parsedAst, modeKey);
        if (modeKey === 'level4' || allowNegatives || !hasNegativeOrFractionalStep(builtSpec)) {
            return builtSpec;
        }
    }

    const fallbackAst = parseExpression('24 / 4 * 2 + (9 - 5)');
    return buildPemdasProblemFromAst(fallbackAst, modeKey);
}

function checkExponentMultiplyMisconception(stepObj, studentAst, studentValFrac) {
    const meta = stepObj.diagnosticMeta;
    if (!meta || !meta.baseFrac || !Number.isInteger(meta.exponentInt) || meta.exponentInt < 2) {
        return null;
    }
    const wrongProdFrac = meta.baseFrac.mul(new Fraction(meta.exponentInt, 1));
    if (wrongProdFrac.equals(meta.subResultFrac)) {
        return null;
    }

    const baseStr = formatNumberPlain(meta.baseFrac, meta.baseDisplayMode || 'auto');
    const wrongStr = formatNumberPlain(wrongProdFrac, meta.baseDisplayMode || 'auto');
    const trapMsg = `Careful! ${baseStr}^${meta.exponentInt} means multiplying ${baseStr} by itself ${meta.exponentInt} times, NOT ${baseStr} × ${meta.exponentInt} = ${wrongStr}.`;

    if (studentValFrac && studentValFrac.equals(wrongProdFrac)) {
        return { isCorrect: false, misconceptionCode: 'exp_multiply_trap', feedbackMessage: trapMsg };
    }
    if (meta.currentAstBefore && meta.redexId) {
        const wrongNode = { id: 'w_exp', type: 'literal', frac: wrongProdFrac, displayMode: 'auto' };
        const wrongLineAst = replaceAstNodeById(meta.currentAstBefore, meta.redexId, wrongNode);
        if (areAstsEquivalent(studentAst, wrongLineAst, { allowCommutative: false })) {
            return { isCorrect: false, misconceptionCode: 'exp_multiply_trap', feedbackMessage: trapMsg };
        }
    }
    return null;
}

function checkLeftToRightMisconception(stepObj, studentAst, studentValFrac) {
    const meta = stepObj.diagnosticMeta;
    if (!meta || !meta.siblingOp || !meta.tieLeftFrac || !meta.tieMidFrac || !meta.tieRightFrac) {
        return null;
    }

    if (meta.redexOp === '/' && meta.siblingOp === '*') {
        const rightFirstProd = meta.tieMidFrac.mul(meta.tieRightFrac);
        const wrongCombined = rightFirstProd.n !== 0 ? meta.tieLeftFrac.div(rightFirstProd) : null;
        const wrongLineNode = {
            id: 'w_md',
            type: 'binop',
            op: '/',
            left: { id: 'wl', type: 'literal', frac: meta.tieLeftFrac, displayMode: 'auto' },
            right: { id: 'wr', type: 'literal', frac: rightFirstProd, displayMode: 'auto' }
        };
        const wrongFullAst = replaceAstNodeById(meta.currentAstBefore, meta.siblingParentId, wrongLineNode);
        const matchesTrap =
            (studentValFrac && (studentValFrac.equals(rightFirstProd) || (wrongCombined && studentValFrac.equals(wrongCombined)))) ||
            areAstsEquivalent(studentAst, wrongFullAst, { allowCommutative: false });
        if (matchesTrap) {
            return {
                isCorrect: false,
                misconceptionCode: 'left_to_right_mult_div',
                feedbackMessage: `Left-to-Right Rule! Multiplication does NOT always go before division—they share the same tier, so divide ${meta.tieLeftFrac} ÷ ${meta.tieMidFrac} on the left BEFORE multiplying by ${meta.tieRightFrac}.`
            };
        }
    }

    if (meta.redexOp === '-' && meta.siblingOp === '+') {
        const rightFirstSum = meta.tieMidFrac.add(meta.tieRightFrac);
        const wrongCombined = meta.tieLeftFrac.sub(rightFirstSum);
        const wrongLineNode = {
            id: 'w_as',
            type: 'binop',
            op: '-',
            left: { id: 'wl', type: 'literal', frac: meta.tieLeftFrac, displayMode: 'auto' },
            right: { id: 'wr', type: 'literal', frac: rightFirstSum, displayMode: 'auto' }
        };
        const wrongFullAst = replaceAstNodeById(meta.currentAstBefore, meta.siblingParentId, wrongLineNode);
        const matchesTrap =
            (studentValFrac && (studentValFrac.equals(rightFirstSum) || studentValFrac.equals(wrongCombined))) ||
            areAstsEquivalent(studentAst, wrongFullAst, { allowCommutative: false });
        if (matchesTrap) {
            return {
                isCorrect: false,
                misconceptionCode: 'left_to_right_add_sub',
                feedbackMessage: `Left-to-Right Rule! Addition does NOT always go before subtraction—they share the same tier, so subtract ${meta.tieLeftFrac} − ${meta.tieMidFrac} on the left BEFORE adding ${meta.tieRightFrac}.`
            };
        }
    }
    return null;
}

function isRepeatedBaseExpansion(rawText, baseFrac, exponentInt) {
    const normalized = rawText
        .replace(/\\times\b|\\cdot\b|[\u00d7\u00b7]/g, '*')
        .split('*')
        .map((partItem) => partItem.trim())
        .filter((partItem) => partItem.length > 0);
    if (normalized.length !== exponentInt) {
        return false;
    }
    for (const factorStr of normalized) {
        try {
            const factorAst = parseExpression(factorStr);
            const factorVal = evaluateAstExact(factorAst);
            if (!factorVal.equals(baseFrac) || (factorAst.type === 'exp')) {
                return false;
            }
        } catch (parseFactorError) {
            return false;
        }
    }
    return true;
}

function isScalarOrReducedFractionAst(astNode) {
    if (!astNode) {
        return false;
    }
    if (astNode.type === 'literal') {
        return true;
    }
    if (
        astNode.type === 'binop' &&
        astNode.op === '/' &&
        astNode.left.type === 'literal' &&
        astNode.right.type === 'literal' &&
        astNode.left.frac.d === 1 &&
        astNode.right.frac.d === 1 &&
        astNode.right.frac.n > 1
    ) {
        return Fraction.gcd(Math.abs(astNode.left.frac.n), astNode.right.frac.n) === 1;
    }
    return false;
}

function validateExponentsDrillStep(stepObj, trimmedInput, studentAst, studentValFrac) {
    const meta = stepObj.diagnosticMeta;
    const expTrap = checkExponentMultiplyMisconception(stepObj, studentAst, studentValFrac);
    if (expTrap) {
        return expTrap;
    }

    if (stepObj.type === 'expand_power') {
        if (meta.exponentInt >= 2) {
            if (isScalarOrReducedFractionAst(studentAst) && studentValFrac.equals(meta.subResultFrac)) {
                return {
                    isCorrect: false,
                    misconceptionCode: 'value_instead_of_expression',
                    feedbackMessage: `That's the evaluated value! For Step 1, write out the expanded repeated multiplication (${stepObj.expectedInput}), or enter ${trimmedInput} in Final Answer.`
                };
            }
            if (isRepeatedBaseExpansion(trimmedInput, meta.baseFrac, meta.exponentInt)) {
                return { isCorrect: true, misconceptionCode: null, feedbackMessage: 'Great job expanding the repeated multiplication!' };
            }
            return {
                isCorrect: false,
                misconceptionCode: null,
                feedbackMessage: `Write ${meta.exponentInt} copies of the base multiplied together (for example, ${stepObj.expectedInput}).`
            };
        }
        if (isScalarOrReducedFractionAst(studentAst) && studentValFrac.equals(meta.subResultFrac)) {
            return { isCorrect: true, misconceptionCode: null, feedbackMessage: 'Spot on!' };
        }
        return {
            isCorrect: false,
            misconceptionCode: null,
            feedbackMessage: meta.exponentInt === 0
                ? 'Remember: any non-zero number raised to the 0 power equals 1!'
                : `Remember: any base raised to the 1st power equals itself (${stepObj.expectedInput}).`
        };
    }

    if (isScalarOrReducedFractionAst(studentAst) && studentValFrac.equals(meta.subResultFrac)) {
        return { isCorrect: true, misconceptionCode: null, feedbackMessage: 'Exact power evaluated!' };
    }
    return {
        isCorrect: false,
        misconceptionCode: null,
        feedbackMessage: `Multiply all the factors carefully—expected ${stepObj.expectedInput}.`
    };
}

function validateVerbalTranslateStep(stepObj, studentAst, studentValFrac) {
    const meta = stepObj.diagnosticMeta || {};
    if (stepObj.type === 'evaluate_expression') {
        if (studentAst.type === 'literal' && studentValFrac.equals(meta.subResultFrac)) {
            return { isCorrect: true, misconceptionCode: null, feedbackMessage: 'Expression evaluated accurately!' };
        }
        return {
            isCorrect: false,
            misconceptionCode: null,
            feedbackMessage: `Check your arithmetic on the expression—expected ${stepObj.expectedInput}.`
        };
    }

    if (studentAst.type === 'literal') {
        return {
            isCorrect: false,
            misconceptionCode: 'value_instead_of_expression',
            feedbackMessage: `Write the math expression showing the operation (like ${stepObj.expectedInput}), rather than just a single number.`
        };
    }

    if (areAstsEquivalent(studentAst, stepObj.expectedNextAst, { allowCommutative: Boolean(meta.allowCommutative) })) {
        return { isCorrect: true, misconceptionCode: null, feedbackMessage: 'Great translation!' };
    }

    if (meta.ungroupedTrapPlain) {
        const trapAst = parseExpression(meta.ungroupedTrapPlain, { collapseRationalLiterals: false });
        if (areAstsEquivalent(studentAst, trapAst, { allowCommutative: true })) {
            return {
                isCorrect: false,
                misconceptionCode: 'missing_parentheses_trap',
                feedbackMessage: `Watch the order of operations! Without parentheses around the first phrase, × or ÷ would happen too early. Try ${stepObj.expectedInput}.`
            };
        }
    }

    return {
        isCorrect: false,
        misconceptionCode: null,
        feedbackMessage: `Re-read the phrase carefully and check your operators and grouping—expected ${stepObj.expectedInput}.`
    };
}

/**
 * Validates a student's partial/step input on stepIdx (0-based) with dual-format support
 * (scalar sub-result OR full rewritten funnel line) and targeted misconception diagnostics.
 */
export function validatePemdasStepInput(problemSpec, stepIdx, rawStudentInput) {
    if (!problemSpec || !Array.isArray(problemSpec.steps) || stepIdx < 0 || stepIdx >= problemSpec.steps.length) {
        return { isCorrect: false, misconceptionCode: null, feedbackMessage: 'Invalid solver step index.' };
    }
    const trimmedInput = typeof rawStudentInput === 'string' ? rawStudentInput.trim() : '';
    if (trimmedInput.length === 0) {
        return { isCorrect: false, misconceptionCode: null, feedbackMessage: 'Enter a step result before checking.' };
    }

    const activeStep = problemSpec.steps[stepIdx];
    let studentAst = null;
    let studentValFrac = null;
    try {
        const parseOpts = problemSpec.category === 'verbal_translate'
            ? { collapseRationalLiterals: false }
            : { collapseRationalLiterals: true };
        studentAst = parseExpression(trimmedInput, parseOpts);
        studentValFrac = evaluateAstExact(studentAst);
    } catch (parseStepError) {
        return {
            isCorrect: false,
            misconceptionCode: null,
            feedbackMessage: parseStepError.message || 'Check your math syntax and grouping symbols.'
        };
    }

    if (problemSpec.category === 'exponents_drill') {
        return validateExponentsDrillStep(activeStep, trimmedInput, studentAst, studentValFrac);
    }
    if (problemSpec.category === 'verbal_translate') {
        return validateVerbalTranslateStep(activeStep, studentAst, studentValFrac);
    }

    const subFrac = activeStep.diagnosticMeta.subResultFrac;
    const isScalarMatch =
        isScalarOrReducedFractionAst(studentAst) &&
        studentValFrac.equals(subFrac);
    const isFullLineMatch = areAstsEquivalent(studentAst, activeStep.expectedNextAst, {
        allowCommutative: false
    });

    if (isScalarMatch || isFullLineMatch) {
        return {
            isCorrect: true,
            misconceptionCode: null,
            feedbackMessage: `Nice work! ${activeStep.badgeLabel} narrows the funnel cleanly.`
        };
    }

    const expTrap = checkExponentMultiplyMisconception(activeStep, studentAst, studentValFrac);
    if (expTrap) return expTrap;

    const ltorTrap = checkLeftToRightMisconception(activeStep, studentAst, studentValFrac);
    if (ltorTrap) return ltorTrap;

    return {
        isCorrect: false,
        misconceptionCode: null,
        feedbackMessage: `Focus on ${activeStep.badgeLabel}: enter either that step's result (${activeStep.expectedInput}) or the full next funnel line.`
    };
}

/**
 * Validates the student's Box 2 Final Answer input against the exact reduced final result.
 */
export function validatePemdasFinalInput(problemSpec, rawFinalInput) {
    const trimmedFinal = typeof rawFinalInput === 'string' ? rawFinalInput.trim() : '';
    if (trimmedFinal.length === 0) {
        return { isCorrect: false, misconceptionCode: null, feedbackMessage: 'Enter your final answer first.' };
    }

    let parsedFinalAst = null;
    let parsedFinalFrac = null;
    try {
        parsedFinalAst = parseExpression(trimmedFinal);
        parsedFinalFrac = evaluateAstExact(parsedFinalAst);
    } catch (parseFinalError) {
        return {
            isCorrect: false,
            misconceptionCode: null,
            feedbackMessage: parseFinalError.message || 'Enter a valid number or simplified fraction.'
        };
    }

    if (!isScalarOrReducedFractionAst(parsedFinalAst)) {
        return {
            isCorrect: false,
            misconceptionCode: null,
            feedbackMessage: 'Simplify completely to a single number, decimal, or reduced fraction for the Final Answer.'
        };
    }

    const targetFinalFrac = evaluateAstExact(parseExpression(problemSpec.finalExpected));
    if (parsedFinalFrac.equals(targetFinalFrac)) {
        return {
            isCorrect: true,
            misconceptionCode: null,
            feedbackMessage: `Awesome! Final answer ${problemSpec.finalExpected} is exact!`
        };
    }

    for (const stepObj of problemSpec.steps) {
        const expTrap = checkExponentMultiplyMisconception(stepObj, parsedFinalAst, parsedFinalFrac);
        if (expTrap) return expTrap;
        const ltorTrap = checkLeftToRightMisconception(stepObj, parsedFinalAst, parsedFinalFrac);
        if (ltorTrap) return ltorTrap;
    }

    return {
        isCorrect: false,
        misconceptionCode: null,
        feedbackMessage: 'Not quite—try working down the funnel one step at a time in Box 1!'
    };
}
