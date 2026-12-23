import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { InlineCodeText } from '../ui/InlineCodeText';

describe('InlineCodeText', () => {
  it('renders plain text without code elements when no backticks are present', () => {
    const { container } = render(<InlineCodeText text="Plain sentence with no code." />);
    expect(screen.getByText('Plain sentence with no code.')).toBeInTheDocument();
    expect(container.querySelectorAll('code')).toHaveLength(0);
  });

  it('renders a single backtick-delimited span as a styled code element', () => {
    const { container } = render(<InlineCodeText text="Run `git add .` to stage changes." />);
    const codes = container.querySelectorAll('code');
    expect(codes).toHaveLength(1);
    expect(codes[0]).toHaveTextContent('git add .');
    expect(codes[0]).toHaveClass('font-mono', 'bg-stone', 'text-ink');
    expect(container).toHaveTextContent('Run git add . to stage changes.');
    expect(container.textContent).not.toContain('`');
  });

  it('renders multiple inline code spans in the same sentence', () => {
    const { container } = render(
      <InlineCodeText text="Use `git status` then `git commit -m fix` on `main`." />,
    );
    const codes = Array.from(container.querySelectorAll('code')).map((el) => el.textContent);
    expect(codes).toEqual(['git status', 'git commit -m fix', 'main']);
    expect(container.textContent).not.toContain('`');
  });

  it('leaves unmatched backticks as plain text safely', () => {
    const { container } = render(
      <InlineCodeText text="Run `git status` and watch `unclosed" />,
    );
    const codes = Array.from(container.querySelectorAll('code')).map((el) => el.textContent);
    expect(codes).toEqual(['git status']);
    expect(container).toHaveTextContent('Run git status and watch `unclosed');
  });

  it('applies an optional className wrapper when provided', () => {
    const { container } = render(
      <InlineCodeText text="Check `HEAD`." className="custom-prose" />,
    );
    const wrapper = container.firstElementChild;
    expect(wrapper).toHaveClass('custom-prose');
    expect(wrapper?.querySelector('code')).toHaveTextContent('HEAD');
  });

  it('leaves empty double backticks as plain text instead of an empty code pill', () => {
    const { container } = render(<InlineCodeText text="Ignore `` empty delimiters." />);
    expect(container.querySelectorAll('code')).toHaveLength(0);
    expect(container).toHaveTextContent('Ignore `` empty delimiters.');
  });
});
