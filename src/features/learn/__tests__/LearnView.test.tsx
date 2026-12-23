import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LearnView } from '../index';

describe('LearnView', () => {
  it('renders track-grouped sidebar with all 17 labs and completion progress', () => {
    render(
      <LearnView
        completedLessonIds={['lesson-01', 'lesson-02']}
        onCompleteLesson={vi.fn()}
      />,
    );

    const sidebar = screen.getByRole('navigation', { name: /guided labs/i });
    expect(within(sidebar).getByText(/Foundations/i)).toBeInTheDocument();
    expect(within(sidebar).getByText(/Day-to-Day Engineering/i)).toBeInTheDocument();
    expect(within(sidebar).getByText(/Advanced Git Mastery/i)).toBeInTheDocument();
    expect(within(sidebar).getByText(/Big Tech & Google-Scale/i)).toBeInTheDocument();
    expect(screen.getByText(/2 \/ 17/i)).toBeInTheDocument();
    expect(within(sidebar).getAllByRole('button', { name: /lab \d+/i })).toHaveLength(17);
  });

  it('opens the requested initialLessonSlug and shows editorial sections', () => {
    render(
      <LearnView
        completedLessonIds={[]}
        onCompleteLesson={vi.fn()}
        initialLessonSlug="12-bisect-bug-hunt"
      />,
    );

    expect(
      screen.getByRole('heading', { name: /Binary-Search Bugs with git bisect/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Mental Model/i)).toBeInTheDocument();
    expect(screen.getByText(/How Big Tech Does It/i)).toBeInTheDocument();
    expect(screen.getByText(/Objective/i)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /commit history graph|commit graph/i })).toBeInTheDocument();
  });

  it('reveals progressive hints one at a time', async () => {
    const user = userEvent.setup();
    render(
      <LearnView
        completedLessonIds={[]}
        onCompleteLesson={vi.fn()}
        initialLessonSlug="01-four-zones"
      />,
    );

    const hintBtn = screen.getByRole('button', { name: /show hint/i });
    expect(screen.queryByText(/Hint 1:/i)).not.toBeInTheDocument();

    await user.click(hintBtn);
    expect(screen.getByText(/Hint 1:/i)).toBeInTheDocument();
    expect(screen.queryByText(/Hint 2:/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /next hint/i }));
    expect(screen.getByText(/Hint 2:/i)).toBeInTheDocument();
  });

  it('runs terminal commands, completes a lab, shows banner, and resets cleanly', async () => {
    const user = userEvent.setup();
    const onCompleteLesson = vi.fn();
    render(
      <LearnView
        completedLessonIds={[]}
        onCompleteLesson={onCompleteLesson}
        initialLessonSlug="01-four-zones"
      />,
    );

    const input = screen.getByRole('textbox', { name: /git command input/i });
    for (const cmd of [
      'git add README.md docs/onboarding.md',
      'git commit -m "docs: update README and add onboarding guide"',
      'git push',
    ]) {
      await user.clear(input);
      await user.type(input, `${cmd}{Enter}`);
    }

    expect(onCompleteLesson).toHaveBeenCalledWith('lesson-01');
    expect(screen.getByText(/Lab Complete/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /reset lab/i }));
    expect(screen.queryByText(/Lab Complete/i)).not.toBeInTheDocument();
  });

  it('advances to the next lab when clicking Next Lab', async () => {
    const user = userEvent.setup();
    render(
      <LearnView
        completedLessonIds={[]}
        onCompleteLesson={vi.fn()}
        initialLessonSlug="01-four-zones"
      />,
    );

    await user.click(screen.getByRole('button', { name: /next lab/i }));
    expect(
      screen.getByRole('heading', { name: /Branches Are Just Pointers/i }),
    ).toBeInTheDocument();
  });

  it('opens the interactive rebase modal when running git rebase -i in lab 08', async () => {
    const user = userEvent.setup();
    render(
      <LearnView
        completedLessonIds={[]}
        onCompleteLesson={vi.fn()}
        initialLessonSlug="08-interactive-rebase-squash"
      />,
    );

    const input = screen.getByRole('textbox', { name: /git command input/i });
    await user.type(input, 'git rebase -i main{Enter}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
