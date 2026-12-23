import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ThemeToggle } from '../ui/ThemeToggle';

describe('ThemeToggle', () => {
  it('renders accessible light-mode toggle button and calls onToggle', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();

    render(<ThemeToggle theme="light" onToggle={onToggle} />);

    const button = screen.getByRole('button', { name: 'Switch to dark mode' });
    expect(button).toHaveAttribute('aria-pressed', 'false');

    await user.click(button);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('renders accessible dark-mode toggle button with aria-pressed true', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();

    render(<ThemeToggle theme="dark" onToggle={onToggle} className="custom-toggle" />);

    const button = screen.getByRole('button', { name: 'Switch to light mode' });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveClass('custom-toggle');

    await user.click(button);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
