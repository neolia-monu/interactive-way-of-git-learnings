import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../App';

describe('App smoke test', () => {
  it('renders the GitAtlas heading and minimal editorial shell', () => {
    render(<App />);

    expect(
      screen.getByRole('heading', { name: /GitAtlas/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('banner')).toBeInTheDocument();
  });
});
