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

  it('renders backticked commands in lesson prose, hints, and completion banner as code elements with no raw backticks', async () => {
    const user = userEvent.setup();
    render(
      <LearnView
        completedLessonIds={[]}
        onCompleteLesson={vi.fn()}
        initialLessonSlug="02-branches-as-pointers"
      />,
    );

    const workspace = screen.getByRole('region', { name: /lab workspace/i });
    const conceptCard = workspace.firstElementChild as HTMLElement;

    // Summary, Mental Model, Big Tech note, and Objective contain backticked commands in Lab 02.
    const inlineCodes = Array.from(conceptCard.querySelectorAll('code')).map((el) => el.textContent);
    expect(inlineCodes).toContain('git switch -c feat/banner');
    expect(inlineCodes).toContain('HEAD');
    expect(inlineCodes).toContain('git merge feat/banner');
    expect(inlineCodes).toContain('src/banner.ts');
    expect(inlineCodes).toContain('main');
    expect(conceptCard.textContent).not.toContain('`');

    // Reveal first hint and verify backticked code chip renders without raw backticks.
    await user.click(screen.getByRole('button', { name: /show hint/i }));
    const hintText = screen.getByText(/Hint 1:/i).closest('li') as HTMLElement;
    expect(hintText.querySelector('code')).toHaveTextContent('git switch -c feat/banner');
    expect(hintText.textContent).not.toContain('`');

    // Complete Lab 02 and verify successMessage renders code chips with zero raw backticks.
    const input = screen.getByRole('textbox', { name: /git command input/i });
    for (const cmd of [
      'git switch -c feat/banner',
      'edit src/banner.ts "export const banner = \'Welcome to GitAtlas\';"',
      'git add src/banner.ts',
      'git commit -m "feat: add welcome banner"',
      'git switch main',
      'git merge feat/banner',
    ]) {
      await user.clear(input);
      await user.type(input, `${cmd}{Enter}`);
    }

    const banner = screen.getByText(/Lab Complete/i).closest('div')?.parentElement as HTMLElement;
    expect(banner.textContent).not.toContain('`');
    const bannerCodes = Array.from(banner.querySelectorAll('code')).map((el) => el.textContent);
    expect(bannerCodes).toEqual(['main', 'feat/banner']);
  });
});
