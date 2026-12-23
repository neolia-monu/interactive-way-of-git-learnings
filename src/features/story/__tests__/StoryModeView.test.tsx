import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { STORIES } from '../../../data/stories';
import { StoryModeView } from '../index';

describe('StoryModeView', () => {
  it('renders all 5 chapters, shows completed badges, and honors initialStorySlug', () => {
    render(
      <StoryModeView
        completedStoryIds={['race-to-main']}
        onCompleteStory={vi.fn()}
        initialStorySlug="same-file-collision"
      />,
    );

    expect(screen.getByRole('button', { name: /The Race to main/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /The Same-File Collision/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /The Force-Push Disaster/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /The Semantic Conflict & Merge Queue/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Google-Scale Release Train/i })).toBeInTheDocument();

    expect(screen.getByText(/Completed/i)).toBeInTheDocument();
    expect(screen.getByText(/One shared checkout helper/i)).toBeInTheDocument();
    expect(screen.getByText(/What to Watch Out For/i)).toBeInTheDocument();
  });

  it('supports Prev, Next, Reset, Play/Pause, and step progress dot navigation', async () => {
    const user = userEvent.setup();
    render(
      <StoryModeView
        completedStoryIds={[]}
        onCompleteStory={vi.fn()}
        initialStorySlug="race-to-main"
      />,
    );

    expect(screen.getByText(/Step 1 of 6/i)).toBeInTheDocument();
    const prevBtn = screen.getByRole('button', { name: /Previous step/i });
    const nextBtn = screen.getByRole('button', { name: /Next step/i });
    expect(prevBtn).toBeDisabled();

    await user.click(nextBtn);
    expect(screen.getByText(/Step 2 of 6/i)).toBeInTheDocument();
    expect(screen.getByText(/Parallel commits in flight/i)).toBeInTheDocument();
    expect(prevBtn).not.toBeDisabled();

    const playBtn = screen.getByRole('button', { name: /Play story/i });
    await user.click(playBtn);
    expect(screen.getByRole('button', { name: /Pause story/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Reset story/i }));
    expect(screen.getByText(/Step 1 of 6/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Play story/i })).toBeInTheDocument();

    // Jump straight to step 4 via progress dot
    await user.click(screen.getByRole('button', { name: /Go to step 4:/i }));
    expect(screen.getByText(/Step 4 of 6/i)).toBeInTheDocument();
    expect(screen.getByText(/Leo's push is rejected/i)).toBeInTheDocument();
  });

  it('renders 3 developer cards for google-release-train alongside the remote CI gate', () => {
    render(
      <StoryModeView
        completedStoryIds={[]}
        onCompleteStory={vi.fn()}
        initialStorySlug="google-release-train"
      />,
    );

    expect(screen.getByTestId('dev-card-leo')).toBeInTheDocument();
    expect(screen.getByTestId('dev-card-maya')).toBeInTheDocument();
    expect(screen.getByTestId('dev-card-priya')).toBeInTheDocument();
    expect(screen.getByTestId('remote-ci-card')).toBeInTheDocument();
  });

  it('embeds interactive GitTerminal on checkpoint steps, toggles hint, and verifies solution', async () => {
    const user = userEvent.setup();
    render(
      <StoryModeView
        completedStoryIds={[]}
        onCompleteStory={vi.fn()}
        initialStorySlug="race-to-main"
      />,
    );

    // Step 5 is the Leo checkpoint in race-to-main
    await user.click(screen.getByRole('button', { name: /Go to step 5:/i }));
    expect(screen.getByRole('heading', { name: /Interactive Checkpoint/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Show hint/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Show hint/i }));
    expect(screen.getByText(/git fetch origin, then git rebase origin\/main/i)).toBeInTheDocument();

    const input = screen.getByRole('textbox', { name: /Git command input/i });
    await user.type(input, 'git fetch origin{Enter}');
    await user.type(input, 'git rebase origin/main{Enter}');
    await user.type(input, 'git push --force-with-lease origin main{Enter}');

    await waitFor(() => {
      expect(screen.getAllByText(/Checkpoint Solved/i).length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getAllByText(/Linear history restored/i).length).toBeGreaterThanOrEqual(1);
  });

  it('supports inline conflict resolution inside the checkpoint terminal in same-file-collision', async () => {
    const user = userEvent.setup();
    render(
      <StoryModeView
        completedStoryIds={[]}
        onCompleteStory={vi.fn()}
        initialStorySlug="same-file-collision"
      />,
    );

    // Step 5 is the Maya conflict checkpoint
    await user.click(screen.getByRole('button', { name: /Go to step 5:/i }));
    expect(screen.getByRole('button', { name: /Keep Both/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Keep Both/i }));
    const input = screen.getByRole('textbox', { name: /Git command input/i });
    await user.type(input, 'git commit -m "Merge feature/checkout"{Enter}');

    await waitFor(() => {
      expect(screen.getAllByText(/Checkpoint Solved/i).length).toBeGreaterThanOrEqual(1);
    });
  });

  it('calls onCompleteStory when reaching the final step of a story without a final checkpoint', async () => {
    const user = userEvent.setup();
    const onCompleteStory = vi.fn();
    render(
      <StoryModeView
        completedStoryIds={[]}
        onCompleteStory={onCompleteStory}
        initialStorySlug="race-to-main"
      />,
    );

    await user.click(screen.getByRole('button', { name: /Go to step 6:/i }));
    await waitFor(() => {
      expect(onCompleteStory).toHaveBeenCalledWith('race-to-main');
    });
  });

  it('renders a semantic level-1 heading at the top of Story Mode and avoids hardcoded hex border color', () => {
    render(
      <StoryModeView
        completedStoryIds={[]}
        onCompleteStory={vi.fn()}
        initialStorySlug="race-to-main"
      />,
    );

    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1).toHaveTextContent(/Story Mode/i);

    const remoteCard = screen.getByTestId('remote-ci-card');
    expect(remoteCard.getAttribute('style') ?? '').not.toMatch(/#2D6A4F/i);
  });

  it('formats inline code spans across narration, whatToWatch, and checkpoint prose', async () => {
    const user = userEvent.setup();
    const story = STORIES.find((s) => s.slug === 'race-to-main')!;
    const checkpointStep = story.steps.find((s) => Boolean(s.checkpoint))!;
    const checkpoint = checkpointStep.checkpoint!;
    const cpStepIndex = story.steps.indexOf(checkpointStep) + 1;

    const origNarration = checkpointStep.narration;
    const origWhatToWatch = checkpointStep.whatToWatch;
    const origPrompt = checkpoint.prompt;
    const origHint = checkpoint.hint;
    const origSuccess = checkpoint.successMessage;

    checkpointStep.narration = 'Run `git fetch origin` before rebasing.';
    checkpointStep.whatToWatch = 'Watch `origin/main` advance.';
    checkpoint.prompt = 'Rebase with `git rebase origin/main`.';
    checkpoint.hint = 'Use `git push --force-with-lease origin main`.';
    checkpoint.successMessage = 'Synced `main` safely!';

    try {
      render(
        <StoryModeView
          completedStoryIds={[]}
          onCompleteStory={vi.fn()}
          initialStorySlug="race-to-main"
        />,
      );

      await user.click(screen.getByRole('button', { name: new RegExp(`Go to step ${cpStepIndex}:`, 'i') }));

      const narrationEl = screen.getByText(/before rebasing\./i).closest('p') as HTMLElement;
      expect(narrationEl.querySelector('code')).toHaveTextContent('git fetch origin');
      expect(narrationEl.textContent).not.toContain('`');

      const watchEl = screen.getByText(/advance\./i);
      expect(watchEl.querySelector('code')).toHaveTextContent('origin/main');
      expect(watchEl.textContent).not.toContain('`');

      const promptEl = screen.getByText(/Rebase with/i).closest('p') as HTMLElement;
      expect(promptEl.querySelector('code')).toHaveTextContent('git rebase origin/main');
      expect(promptEl.textContent).not.toContain('`');

      await user.click(screen.getByRole('button', { name: /Show hint/i }));
      const hintEl = screen.getByText(/Use/i).closest('div') as HTMLElement;
      expect(hintEl.querySelector('code')).toHaveTextContent('git push --force-with-lease origin main');
      expect(hintEl.textContent).not.toContain('`');

      const input = screen.getByRole('textbox', { name: /Git command input/i });
      await user.type(input, 'git fetch origin{Enter}');
      await user.type(input, 'git rebase origin/main{Enter}');
      await user.type(input, 'git push --force-with-lease origin main{Enter}');

      await waitFor(() => {
        const solvedEl = screen.getByText((_, el) => el?.tagName === 'DIV' && el.textContent === 'Synced main safely!');
        expect(solvedEl.querySelector('code')).toHaveTextContent('main');
        expect(solvedEl.textContent).not.toContain('`');
      });
    } finally {
      checkpointStep.narration = origNarration;
      checkpointStep.whatToWatch = origWhatToWatch;
      checkpoint.prompt = origPrompt;
      checkpoint.hint = origHint;
      checkpoint.successMessage = origSuccess;
    }
  });
});
