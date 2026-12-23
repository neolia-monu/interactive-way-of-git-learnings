import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createInitialRepo, executeGitCommand } from '../../engine';
import { InteractiveRebaseModal } from '../terminal/InteractiveRebaseModal';

function makeRebaseState() {
  let state = createInitialRepo('clean');
  const baseId = state.branches.main as string;
  state = executeGitCommand(state, 'git switch -c feat/cleanup').state;
  state = executeGitCommand(state, 'touch a.ts').state;
  state = executeGitCommand(state, 'git add a.ts').state;
  state = executeGitCommand(state, 'git commit -m "wip: add a"').state;
  const c1 = state.branches['feat/cleanup'] as string;
  state = executeGitCommand(state, 'touch b.ts').state;
  state = executeGitCommand(state, 'git add b.ts').state;
  state = executeGitCommand(state, 'git commit -m "wip: add b"').state;
  const c2 = state.branches['feat/cleanup'] as string;
  state = executeGitCommand(state, 'touch c.ts').state;
  state = executeGitCommand(state, 'git add c.ts').state;
  state = executeGitCommand(state, 'git commit -m "wip: add c"').state;
  const c3 = state.branches['feat/cleanup'] as string;
  return { state, baseId, c1, c2, c3 };
}

describe('InteractiveRebaseModal', () => {
  it('renders nothing when closed', () => {
    const { state } = makeRebaseState();
    const { container } = render(
      <InteractiveRebaseModal isOpen={false} state={state} baseRef="main" onApply={vi.fn()} onClose={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('lists commits between baseRef and HEAD in oldest-first order', () => {
    const { state } = makeRebaseState();
    render(<InteractiveRebaseModal isOpen state={state} baseRef="main" onApply={vi.fn()} onClose={vi.fn()} />);

    const dialog = screen.getByRole('dialog');
    const items = within(dialog).getAllByTestId('rebase-row');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('wip: add a');
    expect(items[1]).toHaveTextContent('wip: add b');
    expect(items[2]).toHaveTextContent('wip: add c');
  });

  it('allows changing actions, editing message for reword/squash, reordering, and applying plan', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    const { state, c1, c2, c3 } = makeRebaseState();

    render(<InteractiveRebaseModal isOpen state={state} baseRef="main" onApply={onApply} onClose={vi.fn()} />);

    const rows = screen.getAllByTestId('rebase-row');
    // Reword first commit
    await user.selectOptions(within(rows[0]!).getByRole('combobox'), 'reword');
    const msgInput = within(rows[0]!).getByRole('textbox');
    await user.clear(msgInput);
    await user.type(msgInput, 'feat: add a and b');

    // Squash second commit
    await user.selectOptions(within(rows[1]!).getByRole('combobox'), 'squash');
    const squashMsgInput = within(rows[1]!).getByRole('textbox');
    await user.clear(squashMsgInput);
    await user.type(squashMsgInput, 'feat: combined a+b');

    // Drop third commit
    await user.selectOptions(within(rows[2]!).getByRole('combobox'), 'drop');

    // Move third commit up above second
    await user.click(within(rows[2]!).getByRole('button', { name: /move.*up/i }));

    await user.click(screen.getByRole('button', { name: /apply rebase/i }));

    expect(onApply).toHaveBeenCalledWith([
      { commitId: c1, action: 'reword', newMessage: 'feat: add a and b' },
      { commitId: c3, action: 'drop' },
      { commitId: c2, action: 'squash', newMessage: 'feat: combined a+b' },
    ]);
  });

  it('closes on Cancel button or Escape key', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { state } = makeRebaseState();

    render(<InteractiveRebaseModal isOpen state={state} baseRef="main" onApply={vi.fn()} onClose={onClose} />);

    await user.click(screen.getByRole('button', { name: /cancel/i }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
