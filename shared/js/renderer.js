export class MathRenderer {
  /**
   * Safely renders a LaTeX expression to the given element using KaTeX.
   * If displayMode is true, it renders in block mode, otherwise inline.
   */
  static render(latex, element, displayMode = false) {
    if (!element) return;
    try {
      if (typeof katex === 'undefined') {
        element.textContent = latex;
        return;
      }
      // KaTeX v0.16.10 Release Notes & Options (trust + strict htmlExtension for \htmlId View Transitions):
      // https://github.com/KaTeX/KaTeX/releases/tag/v0.16.10
      katex.render(latex, element, {
        throwOnError: false,
        displayMode: displayMode,
        trust: true,
        strict: (errorCode) => (errorCode === 'htmlExtension' ? 'ignore' : 'warn')
      });
    } catch (e) {
      console.error('KaTeX rendering error:', e);
      element.textContent = latex;
    }
  }

  /**
   * Helper to format inline equations for standard display.
   */
  static renderInline(latex, element) {
    MathRenderer.render(latex, element, false);
  }

  /**
   * Helper to format display/block equations.
   */
  static renderBlock(latex, element) {
    MathRenderer.render(latex, element, true);
  }
}

if (typeof window !== 'undefined') {
  window.MathRenderer = MathRenderer;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MathRenderer };
}
