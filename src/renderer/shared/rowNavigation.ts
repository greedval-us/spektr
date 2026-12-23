const directions = ['ArrowUp', 'ArrowDown', 'Home', 'End'];

// Follow the same action across rows. Optional or disabled actions are skipped,
// so navigating from a harmless control can never land on a destructive one.
export function navigateRows(event: KeyboardEvent) {
  const list = event.currentTarget;
  const control = event.target;
  if (!(list instanceof HTMLElement) || !(control instanceof HTMLElement) ||
    event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
    event.shiftKey || !directions.includes(event.key)) return;

  const action = list === control ? 'primary' : control.dataset.rowAction;
  if (!action || list.closest('dialog') !== control.closest('dialog')) return;
  const controls = Array.from(list.querySelectorAll<HTMLElement>('[data-row-action]:enabled'))
    .filter(item => item.dataset.rowAction === action && item.closest('dialog') === list.closest('dialog'));
  const index = controls.indexOf(control);
  const backwards = event.key === 'ArrowUp' || event.key === 'End';
  const next = index < 0 || event.key === 'Home' || event.key === 'End'
    ? backwards ? controls.length - 1 : 0
    : index + (backwards ? -1 : 1);
  const target = controls[next];
  if (!target) return;
  event.preventDefault();
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
