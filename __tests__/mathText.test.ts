import { JOIN, latexToText as rawLatex, mathText as rawMath } from '@/lib/mathText';

// The word joiner is invisible; compare what the student sees.
const seen = (s: string) => s.split(JOIN).join('');
const mathText = (s: string | null) => seen(rawMath(s));
const latexToText = (s: string) => seen(rawLatex(s));

describe('maths in cards, shown as text', () => {
  it('rewrites the two production cards', () => {
    expect(mathText("If $h(x) = f(x) \\cdot g(x)$, what is the formula for $h'(x)$?")).toBe(
      'If h(x) = f(x) · g(x), what is the formula for h′(x)?',
    );
    expect(mathText("$h'(x) = f'(x) \\cdot g(x) + f(x) \\cdot g'(x)$")).toBe('h′(x) = f′(x) · g(x) + f(x) · g′(x)');
  });

  it('leaves text with no maths exactly as it was', () => {
    const plain = 'The derivative measures rate of change.';
    expect(mathText(plain)).toBe(plain);
    expect(mathText(null)).toBe('');
  });

  it('keeps money as money', () => {
    expect(mathText('It costs $5 and $10 for two.')).toBe('It costs $5 and $10 for two.');
    expect(mathText('Between $ 3 and $ 4')).toBe('Between $ 3 and $ 4');
  });

  it('understands every delimiter the models use', () => {
    expect(mathText('$$x^2$$')).toBe('x²');
    expect(mathText('\\(x^2\\)')).toBe('x²');
    expect(mathText('\\[x^2\\]')).toBe('x²');
  });
});

describe('line breaks', () => {
  it("never lets a line break split g′ from (x)", () => {
    expect(rawMath("$g'(x)$")).toBe(`g′${JOIN}(x)`);
  });
});

describe('the expressions themselves', () => {
  it.each([
    ['x^2 + y^{10}', 'x² + y¹⁰'],
    ['a_1 + a_{n}', 'a₁ + aₙ'],
    ['e^{-x}', 'e⁻ˣ'],
    ['\\frac{1}{2}', '1/2'],
    ['\\frac{a+b}{c}', '(a+b)/c'],
    ['\\frac{d}{dx} x^n = n x^{n-1}', 'd/dx xⁿ = n xⁿ⁻¹'],
    ['\\sqrt{x}', '√x'],
    ['\\sqrt{x+1}', '√(x+1)'],
    ['\\sqrt[3]{8}', '∛8'],
    ['\\alpha + \\beta \\leq \\pi', 'α + β ≤ π'],
    ['\\sin^2\\theta + \\cos^2\\theta = 1', 'sin²θ + cos²θ = 1'],
    ['\\int_0^1 x\\,dx', '∫₀¹ x dx'],
    ['\\lim_{x \\to 0} \\frac{\\sin x}{x}', 'lim_(x → 0) (sin x)/x'],
    ['\\left( \\frac{a}{b} \\right)', '( a/b )'],
    ['\\text{speed} = \\frac{d}{t}', 'speed = d/t'],
    ['90^\\circ', '90°'],
    ['\\vec{v}', 'v⃗'],
    ['f\'\'(x)', 'f″(x)'],
    ['3 - 2', '3 − 2'],
    ['\\mathbb{R}', 'R'],
    ['\\unknowncommand x', 'unknowncommand x'],
  ])('%s → %s', (src, out) => {
    expect(latexToText(src)).toBe(out);
  });

  it('never leaves a backslash, brace or dollar sign from the maths behind', () => {
    const out = mathText('$\\frac{\\partial f}{\\partial x} = \\sum_{i=1}^{n} \\left( x_i \\right)$');
    expect(out).toBe('(∂ f)/(∂ x) = Σᵢ₌₁ⁿ ( xᵢ )');
  });
  it('keeps braces the maths asks for, as in a set', () => {
    expect(latexToText('\\{1, 2\\}')).toBe('{1, 2}');
  });
});
