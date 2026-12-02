// Spec 05 task 1.3: argument parsing, valid and invalid.
import { describe, expect, it } from 'vitest';
import { parseCliArgs, UsageError } from '../../cli/args';

const parse = (...argv: string[]) => parseCliArgs(argv);

describe('parseCliArgs: valid command lines', () => {
  it('applies the defaults (R1.2)', () => {
    expect(parse('audit', 'src/demo/*.html')).toEqual({
      targets: ['src/demo/*.html'],
      failOn: 'serious',
      maxLevel: null,
      baseline: null,
      writeBaseline: null,
      allowGrowth: false,
      exact: false,
      format: 'text',
      out: null,
      width: 1280,
    });
  });

  it('reads every option', () => {
    expect(
      parse(
        'audit',
        'a.html',
        'b.htm',
        '--fail-on',
        'critical',
        '--max-level',
        '40',
        '--baseline',
        'base.json',
        '--write-baseline',
        'out.json',
        '--allow-growth',
        '--exact',
        '--format',
        'md',
        '--out',
        'r.md',
        '--width',
        '375',
      ),
    ).toEqual({
      targets: ['a.html', 'b.htm'],
      failOn: 'critical',
      maxLevel: 40,
      baseline: 'base.json',
      writeBaseline: 'out.json',
      allowGrowth: true,
      exact: true,
      format: 'md',
      out: 'r.md',
      width: 375,
    });
  });

  it('accepts options before the targets and the --name=value form', () => {
    const options = parse('audit', '--fail-on=none', '--width=768', 'a.html');
    expect(options).toMatchObject({ failOn: 'none', width: 768, targets: ['a.html'] });
  });

  it.each(['minor', 'moderate', 'serious', 'critical', 'none'])('accepts --fail-on %s', (level) => {
    expect(parse('audit', 'a.html', '--fail-on', level)).toMatchObject({ failOn: level });
  });

  it('accepts the limits of --max-level', () => {
    expect(parse('audit', 'a.html', '--max-level', '0')).toMatchObject({ maxLevel: 0 });
    expect(parse('audit', 'a.html', '--max-level', '100')).toMatchObject({ maxLevel: 100 });
  });

  it('returns help, even with other valid options', () => {
    expect(parse('--help')).toEqual({ help: true });
    expect(parse('audit', 'a.html', '--help')).toEqual({ help: true });
  });
});

describe('parseCliArgs: invalid command lines throw UsageError', () => {
  const invalid: Array<[string, string[], RegExp]> = [
    ['no command at all', [], /Missing command/],
    ['an unknown command', ['scan', 'a.html'], /Unknown command "scan"/],
    ['no target', ['audit'], /No target/],
    ['no target but options', ['audit', '--fail-on', 'none'], /No target/],
    ['an empty target', ['audit', ''], /cannot be empty/],
    ['--allow-growth alone', ['audit', 'a.html', '--allow-growth'], /--allow-growth only works/],
    ['--exact without --baseline', ['audit', 'a.html', '--exact'], /--exact needs --baseline/],
    [
      '--exact with only --write-baseline',
      ['audit', 'a.html', '--exact', '--write-baseline', 'b.json'],
      /--exact needs --baseline/,
    ],
    ['--max-level above 100', ['audit', 'a.html', '--max-level', '101'], /--max-level/],
    ['a negative --max-level', ['audit', 'a.html', '--max-level=-1'], /--max-level/],
    ['a fractional --max-level', ['audit', 'a.html', '--max-level', '1.5'], /--max-level/],
    ['a non-numeric --max-level', ['audit', 'a.html', '--max-level', 'high'], /--max-level/],
    ['an empty --max-level', ['audit', 'a.html', '--max-level='], /--max-level/],
    ['--width 500', ['audit', 'a.html', '--width', '500'], /--width must be one of 375, 768, 1280/],
    ['--width 1280px', ['audit', 'a.html', '--width', '1280px'], /--width/],
    ['--fail-on bogus', ['audit', 'a.html', '--fail-on', 'bogus'], /--fail-on must be one of/],
    ['--fail-on in capitals', ['audit', 'a.html', '--fail-on', 'SERIOUS'], /--fail-on/],
    [
      '--format pdf',
      ['audit', 'a.html', '--format', 'pdf'],
      /--format must be one of text, json, md/,
    ],
    ['an unknown option', ['audit', 'a.html', '--verbose'], /verbose/],
    ['an unknown short option', ['audit', 'a.html', '-x'], /-x/],
    ['an option without its value', ['audit', 'a.html', '--out'], /--out/],
    ['an option that swallows the next flag', ['audit', 'a.html', '--out', '--exact'], /--out/],
    ['an empty --baseline name', ['audit', 'a.html', '--baseline='], /--baseline needs a file/],
    ['a value for a flag', ['audit', 'a.html', '--exact=yes'], /exact/],
  ];

  it.each(invalid)('%s', (_name, argv, message) => {
    expect(() => parseCliArgs(argv)).toThrow(UsageError);
    expect(() => parseCliArgs(argv)).toThrow(message);
  });

  it('never throws anything but UsageError for a few hostile tokens', () => {
    for (const token of [
      '--',
      '-',
      '---',
      '--=',
      '__proto__',
      '--__proto__',
      '\u0000',
      '--help=1',
    ]) {
      try {
        parseCliArgs(['audit', 'a.html', token]);
      } catch (error) {
        expect(error).toBeInstanceOf(UsageError);
      }
    }
  });
});
