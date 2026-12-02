/**
 * Pure ES6+ Recursive-Descent Arithmetic Parser, Exact Rational Evaluator,
 * Structural AST Comparator, and KaTeX \htmlId Serializer for Order of Operations.
 *
 * Security & Invariants:
 * - Zero DOM access, zero eval(), zero new Function().
 * - Strict allow-list tokenization, length cap (<= 120 chars), and recursion depth cap (<= 10).
 * - Exact rational arithmetic via Fraction (no IEEE-754 float drift on decimals like 0.3^2 = 0.09).
 */

import { Fraction } from '../../shared/js/fraction.js';

export const MAX_EXPR_LENGTH = 120;
export const MAX_AST_DEPTH = 10;
export const MAX_EXPONENT_VALUE = 10;

const MAX_SAFE_COMPONENT = 1000000000;
const MAX_DECIMAL_PLACES = 6;
const DECIMAL_BASE = 10;
const FACTOR_TWO = 2;
const FACTOR_FIVE = 5;
const AUTO_DECIMAL_MAX_DENOM = 1000;

/**
 * Raises an exact Fraction to an integer power (0 <= exponentInt <= 10).
 * Rejects indeterminate 0^0, negative exponents, and integer overflow.
 */
export function powFraction(baseFrac, exponentInt) {
    if (!(baseFrac instanceof Fraction)) {
        throw new Error('Base must be an exact Fraction instance.');
    }
    if (!Number.isInteger(exponentInt)) {
        throw new Error('Exponent must be a whole-number integer.');
    }
    if (exponentInt < 0) {
        throw new Error('Negative exponents are out of scope for Grades 5-6 Order of Operations.');
    }
    if (exponentInt > MAX_EXPONENT_VALUE) {
        throw new Error(`Exponent cannot exceed ${MAX_EXPONENT_VALUE}.`);
    }
    if (baseFrac.n === 0 && exponentInt === 0) {
        throw new Error('0^0 is indeterminate.');
    }
    if (exponentInt === 0) {
        return new Fraction(1, 1);
    }
    if (baseFrac.n === 0) {
        return new Fraction(0, 1);
    }

    let numProduct = 1;
    let denProduct = 1;
    for (let factorStep = 0; factorStep < exponentInt; factorStep++) {
        numProduct *= baseFrac.n;
        denProduct *= baseFrac.d;
        if (Math.abs(numProduct) > MAX_SAFE_COMPONENT || Math.abs(denProduct) > MAX_SAFE_COMPONENT) {
            throw new Error('Power result exceeds safe rational bounds.');
        }
    }
    return new Fraction(numProduct, denProduct);
}

/**
 * Checks whether a positive reduced denominator terminates cleanly in base 10.
 */
export function getTerminatingDecimalScale(denValue) {
    if (!Number.isInteger(denValue) || denValue <= 0) {
        return null;
    }
    let remainingDen = denValue;
    let twoCount = 0;
    let fiveCount = 0;

    while (remainingDen % FACTOR_TWO === 0) {
        remainingDen /= FACTOR_TWO;
        twoCount++;
    }
    while (remainingDen % FACTOR_FIVE === 0) {
        remainingDen /= FACTOR_FIVE;
        fiveCount++;
    }
    if (remainingDen !== 1) {
        return null;
    }

    const decimalPlaces = Math.max(twoCount, fiveCount);
    if (decimalPlaces > MAX_DECIMAL_PLACES) {
        return null;
    }
    return { decimalPlaces, twoCount, fiveCount };
}

function shouldRenderDecimal(frac, displayMode, formatOptions) {
    if (frac.d === 1) {
        return false;
    }
    if (displayMode === 'decimal') {
        return getTerminatingDecimalScale(frac.d) !== null;
    }
    const decimalActive = Boolean(formatOptions && formatOptions.decimalActive);
    if (displayMode === 'auto' && decimalActive && frac.d <= AUTO_DECIMAL_MAX_DENOM) {
        return getTerminatingDecimalScale(frac.d) !== null;
    }
    return false;
}

function formatExactTerminatingDecimal(frac, scaleInfo) {
    const twoPadExp = scaleInfo.decimalPlaces - scaleInfo.twoCount;
    const fivePadExp = scaleInfo.decimalPlaces - scaleInfo.fiveCount;
    const multiplier = (FACTOR_TWO ** twoPadExp) * (FACTOR_FIVE ** fivePadExp);
    const scaledAbsNum = Math.abs(frac.n) * multiplier;
    const tenPower = DECIMAL_BASE ** scaleInfo.decimalPlaces;
    const wholeDigits = Math.floor(scaledAbsNum / tenPower);
    const remDigits = scaledAbsNum % tenPower;
    const signPrefix = frac.n < 0 ? '-' : '';

    if (scaleInfo.decimalPlaces === 0 || remDigits === 0) {
        return `${signPrefix}${wholeDigits}`;
    }
    const paddedFrac = String(remDigits).padStart(scaleInfo.decimalPlaces, '0').replace(/0+$/, '');
    return `${signPrefix}${wholeDigits}.${paddedFrac}`;
}

/**
 * Formats a Fraction as plain ASCII text without floating-point division drift.
 */
export function formatNumberPlain(frac, displayMode = 'auto', formatOptions = {}) {
    if (!(frac instanceof Fraction)) {
        throw new Error('Expected Fraction instance in formatNumberPlain.');
    }
    if (frac.d === 1) {
        return `${frac.n}`;
    }
    if (shouldRenderDecimal(frac, displayMode, formatOptions)) {
        const scaleInfo = getTerminatingDecimalScale(frac.d);
        if (scaleInfo !== null) {
            return formatExactTerminatingDecimal(frac, scaleInfo);
        }
    }
    return `${frac.n}/${frac.d}`;
}

/**
 * Formats a Fraction as KaTeX math markup without floating-point division drift.
 */
export function formatNumberTex(frac, displayMode = 'auto', formatOptions = {}) {
    if (!(frac instanceof Fraction)) {
        throw new Error('Expected Fraction instance in formatNumberTex.');
    }
    if (frac.d === 1) {
        return `${frac.n}`;
    }
    if (shouldRenderDecimal(frac, displayMode, formatOptions)) {
        const scaleInfo = getTerminatingDecimalScale(frac.d);
        if (scaleInfo !== null) {
            return formatExactTerminatingDecimal(frac, scaleInfo);
        }
    }
    return frac.toTeX(false);
}

function parseExactNumberToken(tokenText) {
    if (!tokenText.includes('.')) {
        const parsedInt = Number(tokenText);
        if (!Number.isSafeInteger(parsedInt) || Math.abs(parsedInt) > MAX_SAFE_COMPONENT) {
            throw new Error(`Number "${tokenText}" is too large.`);
        }
        return { frac: new Fraction(parsedInt, 1), displayMode: 'int' };
    }

    const parts = tokenText.split('.');
    if (parts.length !== 2 || parts[1].length === 0) {
        throw new Error(`Invalid decimal number "${tokenText}".`);
    }
    if (parts[1].length > MAX_DECIMAL_PLACES) {
        throw new Error(`Decimal "${tokenText}" exceeds ${MAX_DECIMAL_PLACES} decimal places.`);
    }

    const wholeText = parts[0].length === 0 ? '0' : parts[0];
    const wholePart = Number(wholeText);
    const fracPart = Number(parts[1]);
    const tenScale = DECIMAL_BASE ** parts[1].length;
    const combinedNum = wholePart * tenScale + fracPart;

    if (!Number.isSafeInteger(combinedNum) || combinedNum > MAX_SAFE_COMPONENT) {
        throw new Error(`Decimal "${tokenText}" exceeds safe rational precision.`);
    }
    return { frac: new Fraction(combinedNum, tenScale), displayMode: 'decimal' };
}

function normalizeInputSymbols(rawInput) {
    return rawInput
        .replace(/\\left\s*\(/g, '(')
        .replace(/\\right\s*\)/g, ')')
        .replace(/\\left\s*\[/g, '[')
        .replace(/\\right\s*\]/g, ']')
        .replace(/\\times\b/g, '*')
        .replace(/\\cdot\b/g, '*')
        .replace(/\\div\b/g, '/')
        .replace(/[\u2212\u2013\u2014]/g, '-')
        .replace(/[\u00d7\u00b7\u22c5]/g, '*')
        .replace(/\u00f7/g, '/');
}

const SINGLE_CHAR_TOKENS = {
    '+': 'PLUS',
    '-': 'MINUS',
    '*': 'STAR',
    '/': 'SLASH',
    '^': 'CARET',
    '(': 'LPAREN',
    ')': 'RPAREN',
    '[': 'LBRACKET',
    ']': 'RBRACKET',
    '{': 'LBRACE',
    '}': 'RBRACE',
    ',': 'COMMA'
};

function readNumberSubstring(cleanText, startIdx) {
    let cursorIdx = startIdx;
    let dotCount = 0;
    while (cursorIdx < cleanText.length) {
        const ch = cleanText[cursorIdx];
        if (ch >= '0' && ch <= '9') {
            cursorIdx++;
        } else if (ch === '.') {
            dotCount++;
            if (dotCount > 1) {
                throw new Error('Malformed decimal number with multiple decimal points.');
            }
            cursorIdx++;
        } else {
            break;
        }
    }
    const lexeme = cleanText.slice(startIdx, cursorIdx);
    if (lexeme === '.') {
        throw new Error('Unexpected standalone decimal point.');
    }
    return { lexeme, nextIdx: cursorIdx };
}

/**
 * Strict allow-list tokenizer for arithmetic and LaTeX fraction expressions.
 */
export function tokenizeExpression(rawInput) {
    if (typeof rawInput !== 'string') {
        throw new Error('Expression input must be a string.');
    }
    const trimmedInput = rawInput.trim();
    if (trimmedInput.length === 0) {
        throw new Error('Expression cannot be empty.');
    }
    if (trimmedInput.length > MAX_EXPR_LENGTH) {
        throw new Error(`Expression exceeds maximum length of ${MAX_EXPR_LENGTH} characters.`);
    }

    const cleanText = normalizeInputSymbols(trimmedInput);
    const tokenList = [];
    let charIdx = 0;

    while (charIdx < cleanText.length) {
        const currentChar = cleanText[charIdx];
        if (/\s/.test(currentChar)) {
            charIdx++;
            continue;
        }
        if (SINGLE_CHAR_TOKENS[currentChar]) {
            tokenList.push({ type: SINGLE_CHAR_TOKENS[currentChar], raw: currentChar });
            charIdx++;
            continue;
        }
        if ((currentChar >= '0' && currentChar <= '9') || currentChar === '.') {
            const numScan = readNumberSubstring(cleanText, charIdx);
            tokenList.push({ type: 'NUMBER', raw: numScan.lexeme });
            charIdx = numScan.nextIdx;
            continue;
        }
        if (cleanText.startsWith('\\frac', charIdx)) {
            tokenList.push({ type: 'FRAC_CMD', raw: '\\frac' });
            charIdx += 5;
            continue;
        }
        if (cleanText.startsWith('frac', charIdx)) {
            tokenList.push({ type: 'FRAC_FUNC', raw: 'frac' });
            charIdx += 4;
            continue;
        }
        throw new Error(`Unsupported character or symbol "${currentChar}" in expression.`);
    }

    tokenList.push({ type: 'EOF', raw: '' });
    return tokenList;
}

function isSimpleCoprimeFractionPair(numNode, denNode) {
    if (numNode.type !== 'literal' || denNode.type !== 'literal') {
        return false;
    }
    if (numNode.displayMode === 'decimal' || denNode.displayMode === 'decimal') {
        return false;
    }
    if (numNode.frac.d !== 1 || denNode.frac.d !== 1) {
        return false;
    }
    if (denNode.frac.n <= 1) {
        return false;
    }
    return Fraction.gcd(Math.abs(numNode.frac.n), denNode.frac.n) === 1;
}

/**
 * Normalizes immediate scalar wrappers such as (-3) -> literal(-3) or (2/3) -> literal(2/3)
 * whenoptions.collapseRationalLiterals is active (default true).
 */
export function normalizeParsedAst(astNode, nextIdFn, normalizeOptions = {}) {
    const collapseRational = normalizeOptions.collapseRationalLiterals !== false;

    if (astNode.type === 'literal') {
        return astNode;
    }
    if (astNode.type === 'unary_minus') {
        const normOperand = normalizeParsedAst(astNode.operand, nextIdFn, normalizeOptions);
        if (normOperand.type === 'literal') {
            return {
                id: astNode.id,
                type: 'literal',
                frac: normOperand.frac.neg(),
                displayMode: normOperand.displayMode
            };
        }
        return { ...astNode, operand: normOperand };
    }
    if (astNode.type === 'group') {
        const normChild = normalizeParsedAst(astNode.child, nextIdFn, normalizeOptions);
        if (normChild.type === 'literal') {
            return normChild;
        }
        if (
            collapseRational &&
            normChild.type === 'binop' &&
            normChild.op === '/' &&
            isSimpleCoprimeFractionPair(normChild.left, normChild.right)
        ) {
            return {
                id: astNode.id,
                type: 'literal',
                frac: normChild.left.frac.div(normChild.right.frac),
                displayMode: 'fraction'
            };
        }
        return { ...astNode, child: normChild };
    }
    if (astNode.type === 'frac_bar') {
        const normNum = normalizeParsedAst(astNode.num, nextIdFn, normalizeOptions);
        const normDen = normalizeParsedAst(astNode.den, nextIdFn, normalizeOptions);
        if (collapseRational && isSimpleCoprimeFractionPair(normNum, normDen)) {
            return {
                id: astNode.id,
                type: 'literal',
                frac: normNum.frac.div(normDen.frac),
                displayMode: 'fraction'
            };
        }
        return { ...astNode, num: normNum, den: normDen };
    }
    if (astNode.type === 'exp') {
        return {
            ...astNode,
            base: normalizeParsedAst(astNode.base, nextIdFn, normalizeOptions),
            exponent: normalizeParsedAst(astNode.exponent, nextIdFn, normalizeOptions)
        };
    }
    return {
        ...astNode,
        left: normalizeParsedAst(astNode.left, nextIdFn, normalizeOptions),
        right: normalizeParsedAst(astNode.right, nextIdFn, normalizeOptions)
    };
}

function canTriggerImplicitMult(nextTokenType) {
    return (
        nextTokenType === 'LPAREN' ||
        nextTokenType === 'LBRACKET' ||
        nextTokenType === 'FRAC_CMD' ||
        nextTokenType === 'FRAC_FUNC'
    );
}

function createParserState(tokenList) {
    let tokenCursor = 0;
    let nodeCounter = 0;

    function nextNodeId() {
        nodeCounter++;
        return `n${nodeCounter}`;
    }
    function peekToken() {
        return tokenList[tokenCursor];
    }
    function consumeToken(expectedType, mismatchMsg) {
        const currentTok = tokenList[tokenCursor];
        if (expectedType && currentTok.type !== expectedType) {
            throw new Error(mismatchMsg || `Expected ${expectedType} but found "${currentTok.raw || 'end of expression'}".`);
        }
        tokenCursor++;
        return currentTok;
    }
    function guardDepth(depthCount) {
        if (depthCount > MAX_AST_DEPTH) {
            throw new Error(`Expression nesting exceeds maximum depth of ${MAX_AST_DEPTH}.`);
        }
    }

    function parseAddSub(depthCount) {
        guardDepth(depthCount);
        let leftNode = parseMultDiv(depthCount);
        while (peekToken().type === 'PLUS' || peekToken().type === 'MINUS') {
            const opToken = consumeToken();
            const rightNode = parseMultDiv(depthCount);
            leftNode = {
                id: nextNodeId(),
                type: 'binop',
                op: opToken.type === 'PLUS' ? '+' : '-',
                left: leftNode,
                right: rightNode
            };
        }
        return leftNode;
    }

    function parseMultDiv(depthCount) {
        guardDepth(depthCount);
        let leftNode = parseUnary(depthCount);
        while (
            peekToken().type === 'STAR' ||
            peekToken().type === 'SLASH' ||
            canTriggerImplicitMult(peekToken().type)
        ) {
            if (peekToken().type === 'STAR' || peekToken().type === 'SLASH') {
                const opToken = consumeToken();
                const rightNode = parseUnary(depthCount);
                leftNode = {
                    id: nextNodeId(),
                    type: 'binop',
                    op: opToken.type === 'STAR' ? '*' : '/',
                    left: leftNode,
                    right: rightNode
                };
            } else {
                const implicitRight = parseUnary(depthCount);
                leftNode = {
                    id: nextNodeId(),
                    type: 'binop',
                    op: '*',
                    left: leftNode,
                    right: implicitRight
                };
            }
        }
        return leftNode;
    }

    function parseUnary(depthCount) {
        guardDepth(depthCount);
        if (peekToken().type === 'MINUS') {
            consumeToken('MINUS');
            const operandNode = parseUnary(depthCount + 1);
            return { id: nextNodeId(), type: 'unary_minus', operand: operandNode };
        }
        return parsePower(depthCount);
    }

    function parsePower(depthCount) {
        guardDepth(depthCount);
        const baseNode = parsePrimary(depthCount);
        if (peekToken().type === 'CARET') {
            consumeToken('CARET');
            const exponentNode = parseUnary(depthCount + 1);
            return { id: nextNodeId(), type: 'exp', base: baseNode, exponent: exponentNode };
        }
        return baseNode;
    }

    function parsePrimary(depthCount) {
        guardDepth(depthCount);
        const currentTok = peekToken();

        if (currentTok.type === 'NUMBER') {
            consumeToken('NUMBER');
            const parsedNum = parseExactNumberToken(currentTok.raw);
            return {
                id: nextNodeId(),
                type: 'literal',
                frac: parsedNum.frac,
                displayMode: parsedNum.displayMode
            };
        }
        if (currentTok.type === 'LPAREN') {
            consumeToken('LPAREN');
            const innerChild = parseAddSub(depthCount + 1);
            consumeToken('RPAREN', 'Unmatched "(" — missing closing ")".');
            return { id: nextNodeId(), type: 'group', bracket: 'paren', child: innerChild };
        }
        if (currentTok.type === 'LBRACKET') {
            consumeToken('LBRACKET');
            const innerChild = parseAddSub(depthCount + 1);
            consumeToken('RBRACKET', 'Unmatched "[" — missing closing "]".');
            return { id: nextNodeId(), type: 'group', bracket: 'bracket', child: innerChild };
        }
        if (currentTok.type === 'FRAC_CMD') {
            consumeToken('FRAC_CMD');
            consumeToken('LBRACE', 'Expected "{" after \\frac.');
            const numNode = parseAddSub(depthCount + 1);
            consumeToken('RBRACE', 'Expected "}" after \\frac numerator.');
            consumeToken('LBRACE', 'Expected "{" for \\frac denominator.');
            const denNode = parseAddSub(depthCount + 1);
            consumeToken('RBRACE', 'Expected "}" after \\frac denominator.');
            return { id: nextNodeId(), type: 'frac_bar', num: numNode, den: denNode };
        }
        if (currentTok.type === 'FRAC_FUNC') {
            consumeToken('FRAC_FUNC');
            consumeToken('LPAREN', 'Expected "(" after frac.');
            const numNode = parseAddSub(depthCount + 1);
            consumeToken('COMMA', 'Expected "," separating numerator and denominator in frac(a, b).');
            const denNode = parseAddSub(depthCount + 1);
            consumeToken('RPAREN', 'Expected ")" closing frac(a, b).');
            return { id: nextNodeId(), type: 'frac_bar', num: numNode, den: denNode };
        }
        throw new Error(`Unexpected token "${currentTok.raw || currentTok.type}" in expression.`);
    }

    return { parseAddSub, peekToken, nextNodeId };
}

/**
 * Parses an arithmetic expression string into a validated AST with exact Fraction leaves.
 */
export function parseExpression(rawInput, parseOptions = {}) {
    const tokenList = tokenizeExpression(rawInput);
    const parserState = createParserState(tokenList);
    const rawAst = parserState.parseAddSub(1);

    if (parserState.peekToken().type !== 'EOF') {
        const trailingTok = parserState.peekToken();
        throw new Error(`Unexpected trailing token "${trailingTok.raw}" in expression.`);
    }
    return normalizeParsedAst(rawAst, parserState.nextNodeId, parseOptions);
}

/**
 * Evaluates an expression AST to an exact reduced Fraction.
 * Throws explicitly on division by zero, 0^0, or non-integer exponents.
 */
export function evaluateAstExact(astNode) {
    if (!astNode || typeof astNode !== 'object') {
        throw new Error('Invalid AST node.');
    }
    if (astNode.type === 'literal') {
        return astNode.frac;
    }
    if (astNode.type === 'group') {
        return evaluateAstExact(astNode.child);
    }
    if (astNode.type === 'unary_minus') {
        return evaluateAstExact(astNode.operand).neg();
    }
    if (astNode.type === 'frac_bar') {
        const numVal = evaluateAstExact(astNode.num);
        const denVal = evaluateAstExact(astNode.den);
        if (denVal.n === 0) {
            throw new Error('Division by zero in fraction denominator.');
        }
        return numVal.div(denVal);
    }
    if (astNode.type === 'exp') {
        const baseVal = evaluateAstExact(astNode.base);
        const expVal = evaluateAstExact(astNode.exponent);
        if (expVal.d !== 1) {
            throw new Error('Fractional exponents are not supported.');
        }
        return powFraction(baseVal, expVal.n);
    }
    if (astNode.type === 'binop') {
        const leftVal = evaluateAstExact(astNode.left);
        const rightVal = evaluateAstExact(astNode.right);
        if (astNode.op === '+') return leftVal.add(rightVal);
        if (astNode.op === '-') return leftVal.sub(rightVal);
        if (astNode.op === '*') return leftVal.mul(rightVal);
        if (astNode.op === '/') {
            if (rightVal.n === 0) {
                throw new Error('Division by zero is undefined.');
            }
            return leftVal.div(rightVal);
        }
    }
    throw new Error(`Unsupported AST node type "${astNode.type}".`);
}

function getOperatorRank(astNode) {
    if (!astNode) return 99;
    if (astNode.type === 'literal' || astNode.type === 'group' || astNode.type === 'frac_bar') {
        return 5;
    }
    if (astNode.type === 'exp') return 4;
    if (astNode.type === 'unary_minus') return 3;
    if (astNode.type === 'binop' && (astNode.op === '*' || astNode.op === '/')) return 2;
    if (astNode.type === 'binop' && (astNode.op === '+' || astNode.op === '-')) return 1;
    return 0;
}

function needsParensInChild(parentNode, childNode, side) {
    if (childNode.type === 'group' || childNode.type === 'frac_bar') {
        return false;
    }
    if (parentNode.type === 'exp' && side === 'base') {
        if (childNode.type === 'literal') {
            const isFractionBase = childNode.frac.d !== 1 && childNode.displayMode !== 'decimal';
            return childNode.frac.n < 0 || isFractionBase;
        }
        return true;
    }
    if (childNode.type === 'literal') {
        return side === 'right' && childNode.frac.n < 0;
    }
    const parentRank = getOperatorRank(parentNode);
    const childRank = getOperatorRank(childNode);
    if (childRank < parentRank) {
        return true;
    }
    if (childRank === parentRank && parentNode.type === 'binop' && side === 'right') {
        return parentNode.op === '-' || parentNode.op === '/';
    }
    return false;
}

/**
 * Serializes an AST back into clean human-readable ASCII math.
 */
export function astToPlainString(astNode) {
    if (astNode.type === 'literal') {
        return formatNumberPlain(astNode.frac, astNode.displayMode);
    }
    if (astNode.type === 'group') {
        const innerStr = astToPlainString(astNode.child);
        return astNode.bracket === 'bracket' ? `[${innerStr}]` : `(${innerStr})`;
    }
    if (astNode.type === 'frac_bar') {
        return `(${astToPlainString(astNode.num)}) / (${astToPlainString(astNode.den)})`;
    }
    if (astNode.type === 'unary_minus') {
        const opStr = astToPlainString(astNode.operand);
        const wrapOp = getOperatorRank(astNode.operand) < getOperatorRank(astNode);
        return wrapOp ? `-(${opStr})` : `-${opStr}`;
    }
    if (astNode.type === 'exp') {
        const rawBase = astToPlainString(astNode.base);
        const baseStr = needsParensInChild(astNode, astNode.base, 'base') ? `(${rawBase})` : rawBase;
        const rawExp = astToPlainString(astNode.exponent);
        const expStr = astNode.exponent.type === 'literal' && astNode.exponent.frac.n >= 0 ? rawExp : `(${rawExp})`;
        return `${baseStr}^${expStr}`;
    }
    const rawLeft = astToPlainString(astNode.left);
    const rawRight = astToPlainString(astNode.right);
    const leftStr = needsParensInChild(astNode, astNode.left, 'left') ? `(${rawLeft})` : rawLeft;
    const rightStr = needsParensInChild(astNode, astNode.right, 'right') ? `(${rawRight})` : rawRight;
    return `${leftStr} ${astNode.op} ${rightStr}`;
}

function getBinaryLatexOp(opSymbol) {
    if (opSymbol === '*') return '\\times';
    if (opSymbol === '/') return '\\div';
    return opSymbol;
}

function wrapParensTex(innerTex, useHtmlId, wrapPrefix) {
    if (useHtmlId) {
        return `\\htmlId{lp_${wrapPrefix}}{(}${innerTex}\\htmlId{rp_${wrapPrefix}}{)}`;
    }
    return `\\left(${innerTex}\\right)`;
}

/**
 * Serializes an AST into KaTeX markup.
 *
 * External API References:
 * - KaTeX v0.16.10 (\htmlId macro): https://github.com/KaTeX/KaTeX/releases/tag/v0.16.10
 * - View Transitions API (leaf-token morphing): https://developer.mozilla.org/en-US/docs/Web/API/View_Transitions_API
 *
 * CRITICAL INVARIANT: Never nest \htmlId inside another \htmlId!
 * When renderOptions.htmlIdMode is true:
 * - If astNode.id === renderOptions.activeTargetId, returns `\htmlId{active}{activeReplacementTex}` immediately.
 * - Otherwise, only leaf tokens and punctuation carry individual `\htmlId{tok_...}{...}` tags.
 */
export function astToLatex(astNode, renderOptions = {}) {
    if (renderOptions.htmlIdMode && renderOptions.activeTargetId === astNode.id) {
        return `\\htmlId{active}{${renderOptions.activeReplacementTex}}`;
    }
    if (renderOptions.underlineTargetId === astNode.id) {
        const cleanSubtree = astToLatex(astNode, {});
        return `\\textcolor{#4f46e5}{\\underline{${cleanSubtree}}}`;
    }

    const useHtmlId = Boolean(renderOptions.htmlIdMode);

    if (astNode.type === 'literal') {
        const numTex = formatNumberTex(astNode.frac, astNode.displayMode);
        return useHtmlId ? `\\htmlId{tok_${astNode.id}}{${numTex}}` : numTex;
    }
    if (astNode.type === 'group') {
        const innerTex = astToLatex(astNode.child, renderOptions);
        if (astNode.bracket === 'bracket') {
            return useHtmlId
                ? `\\htmlId{lb_${astNode.id}}{[}${innerTex}\\htmlId{rb_${astNode.id}}{]}`
                : `\\left[${innerTex}\\right]`;
        }
        return useHtmlId
            ? `\\htmlId{lp_${astNode.id}}{(}${innerTex}\\htmlId{rp_${astNode.id}}{)}`
            : `\\left(${innerTex}\\right)`;
    }
    if (astNode.type === 'frac_bar') {
        const numTex = astToLatex(astNode.num, renderOptions);
        const denTex = astToLatex(astNode.den, renderOptions);
        return `\\frac{${numTex}}{${denTex}}`;
    }
    if (astNode.type === 'unary_minus') {
        const innerTex = astToLatex(astNode.operand, renderOptions);
        const minusTex = useHtmlId ? `\\htmlId{neg_${astNode.id}}{-}` : '-';
        const wrapOp = getOperatorRank(astNode.operand) < getOperatorRank(astNode);
        return wrapOp ? `${minusTex}${wrapParensTex(innerTex, useHtmlId, astNode.id)}` : `${minusTex}${innerTex}`;
    }
    if (astNode.type === 'exp') {
        const rawBase = astToLatex(astNode.base, renderOptions);
        const baseTex = needsParensInChild(astNode, astNode.base, 'base')
            ? wrapParensTex(rawBase, useHtmlId, `b_${astNode.id}`)
            : rawBase;
        const expTex = astToLatex(astNode.exponent, renderOptions);
        return `{${baseTex}}^{${expTex}}`;
    }

    const rawLeft = astToLatex(astNode.left, renderOptions);
    const rawRight = astToLatex(astNode.right, renderOptions);
    const leftTex = needsParensInChild(astNode, astNode.left, 'left')
        ? wrapParensTex(rawLeft, useHtmlId, `l_${astNode.id}`)
        : rawLeft;
    const rightTex = needsParensInChild(astNode, astNode.right, 'right')
        ? wrapParensTex(rawRight, useHtmlId, `r_${astNode.id}`)
        : rawRight;
    const opLatex = getBinaryLatexOp(astNode.op);
    const opRendered = useHtmlId ? `\\htmlId{op_${astNode.id}}{${opLatex}}` : opLatex;
    return `${leftTex} ${opRendered} ${rightTex}`;
}

function canonicalizeForComparison(astNode) {
    if (astNode.type === 'group') {
        return canonicalizeForComparison(astNode.child);
    }
    if (astNode.type === 'literal') {
        return { type: 'literal', frac: astNode.frac };
    }
    if (astNode.type === 'unary_minus') {
        const innerNode = canonicalizeForComparison(astNode.operand);
        if (innerNode.type === 'literal') {
            return { type: 'literal', frac: innerNode.frac.neg() };
        }
        return { type: 'unary_minus', operand: innerNode };
    }
    if (astNode.type === 'frac_bar') {
        const canNum = canonicalizeForComparison(astNode.num);
        const canDen = canonicalizeForComparison(astNode.den);
        if (canNum.type === 'literal' && canDen.type === 'literal' && canDen.frac.n !== 0) {
            return { type: 'literal', frac: canNum.frac.div(canDen.frac) };
        }
        return { type: 'binop', op: '/', left: canNum, right: canDen };
    }
    if (astNode.type === 'exp') {
        return {
            type: 'exp',
            base: canonicalizeForComparison(astNode.base),
            exponent: canonicalizeForComparison(astNode.exponent)
        };
    }
    const canLeft = canonicalizeForComparison(astNode.left);
    const canRight = canonicalizeForComparison(astNode.right);
    return { type: 'binop', op: astNode.op, left: canLeft, right: canRight };
}

function isSimpleLiteralDivision(canNode) {
    return (
        canNode.type === 'binop' &&
        canNode.op === '/' &&
        canNode.left.type === 'literal' &&
        canNode.right.type === 'literal' &&
        canNode.right.frac.n !== 0
    );
}

/**
 * Compares two ASTs structurally (stripping cosmetic grouping wrappers whose precedence is already encoded).
 * Supports optional commutativity on '+' and '*' for verbal-to-expression translation.
 */
export function areAstsEquivalent(astA, astB, compareOptions = { allowCommutative: false }) {
    const canA = canonicalizeForComparison(astA);
    const canB = canonicalizeForComparison(astB);
    return compareCanonicalNodes(canA, canB, Boolean(compareOptions && compareOptions.allowCommutative));
}

function compareCanonicalNodes(nodeA, nodeB, allowCommutative) {
    if (nodeA.type === 'literal' && isSimpleLiteralDivision(nodeB)) {
        return nodeA.frac.equals(nodeB.left.frac.div(nodeB.right.frac));
    }
    if (nodeB.type === 'literal' && isSimpleLiteralDivision(nodeA)) {
        return nodeB.frac.equals(nodeA.left.frac.div(nodeA.right.frac));
    }
    if (nodeA.type !== nodeB.type) {
        return false;
    }
    if (nodeA.type === 'literal') {
        return nodeA.frac.equals(nodeB.frac);
    }
    if (nodeA.type === 'unary_minus') {
        return compareCanonicalNodes(nodeA.operand, nodeB.operand, allowCommutative);
    }
    if (nodeA.type === 'exp') {
        return (
            compareCanonicalNodes(nodeA.base, nodeB.base, allowCommutative) &&
            compareCanonicalNodes(nodeA.exponent, nodeB.exponent, allowCommutative)
        );
    }
    if (nodeA.type === 'binop') {
        if (nodeA.op !== nodeB.op) {
            return false;
        }
        const directMatch =
            compareCanonicalNodes(nodeA.left, nodeB.left, allowCommutative) &&
            compareCanonicalNodes(nodeA.right, nodeB.right, allowCommutative);
        if (directMatch) {
            return true;
        }
        if (allowCommutative && (nodeA.op === '+' || nodeA.op === '*')) {
            return (
                compareCanonicalNodes(nodeA.left, nodeB.right, allowCommutative) &&
                compareCanonicalNodes(nodeA.right, nodeB.left, allowCommutative)
            );
        }
        return false;
    }
    return false;
}
