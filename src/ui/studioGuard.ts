/**
 * Lets the app ask before leaving the Studio while a take or loop is not in the local library yet.
 * In-app navigation can be confirmed; browser Back (hash change) and iOS page eviction can't be
 * blocked, so the library saves takes automatically instead of relying on these prompts.
 */
let unsaved = false;

const onBeforeUnload = (event: BeforeUnloadEvent) => {
  event.preventDefault();
  event.returnValue = '';
};

export function setStudioUnsaved(value: boolean): void {
  if (value === unsaved) return;
  unsaved = value;
  if (value) window.addEventListener('beforeunload', onBeforeUnload);
  else window.removeEventListener('beforeunload', onBeforeUnload);
}

export function studioHasUnsaved(): boolean {
  return unsaved;
}
