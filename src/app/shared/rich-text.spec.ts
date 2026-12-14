import { RichTextPipe, richText } from './rich-text';

describe('RichTextPipe', () => {
  const pipe = new RichTextPipe();

  it('convierte la negrita y escapa el HTML', () => {
    const html = pipe.transform('**a** <b>');
    expect(html).toContain('<strong>a</strong>');
    expect(html).toContain('&lt;b&gt;');
  });

  it('convierte el código entre comillas invertidas', () => {
    expect(pipe.transform('usa `fit()` antes')).toContain('<code>fit()</code>');
  });

  it('convierte líneas con guion en una lista', () => {
    const html = pipe.transform('- uno\n- dos');
    expect(html.match(/<li>/g)?.length).toBe(2);
    expect(html).toContain('<ul>');
  });

  it('una lista justo debajo de una frase también es lista', () => {
    const html = pipe.transform('Hay dos tipos:\n- fuerte\n- débil');
    expect(html).toBe('<p>Hay dos tipos:</p><ul><li>fuerte</li><li>débil</li></ul>');
  });

  it('separa párrafos', () => {
    expect(pipe.transform('uno\n\ndos').match(/<p>/g)?.length).toBe(2);
  });
});

describe('richText con términos', () => {
  it('marca el código que tiene explicación', () => {
    expect(richText('usa `append(x)`', ['append(x)'])).toBe(
      '<p>usa <button type="button" class="explain" data-term="0"><code>append(x)</code></button></p>',
    );
  });

  it('marca la negrita que tiene explicación', () => {
    expect(richText('una **cola**', ['pila', 'cola'])).toContain('<button type="button" class="explain" data-term="1"><strong>cola</strong></button>');
  });

  it('no marca lo que no está en la lista', () => {
    expect(richText('`pop()` y **pila**', ['append(x)'])).not.toContain('<button');
  });

  it('marca todas las apariciones', () => {
    expect(richText('`x` y `x`', ['x']).match(/<button/g)?.length).toBe(2);
  });

  it('un término con < y & coincide y sigue escapado', () => {
    const html = richText('mira `a < b & c`', ['a < b & c']);
    expect(html).toContain('data-term="0"><code>a &lt; b &amp; c</code>');
  });
});

describe('richText, negrita con código dentro', () => {
  it('el término va sin comillas invertidas y se marca una sola vez', () => {
    const html = richText('usa **`pop(i)`** ya', ['pop(i)']);
    expect(html.match(/<button/g)?.length).toBe(1);
    expect(html).toContain('<strong><code>pop(i)</code></strong></button>');
  });
});
