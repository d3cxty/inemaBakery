export type NavigationClick = {
  currentPathname: string;
  href: string;
  target?: string | null;
  download?: string | null;
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
};

export function shouldShowProgress(click: NavigationClick): boolean {
  if (
    !click.href ||
    click.button !== 0 ||
    click.metaKey ||
    click.ctrlKey ||
    click.shiftKey ||
    click.altKey ||
    click.target ||
    (click.download !== null && click.download !== undefined)
  ) {
    return false;
  }

  let destination: URL;
  try {
    destination = new URL(click.href, `http://local${click.currentPathname}`);
  } catch {
    return false;
  }
  if (destination.origin !== "http://local") return false;
  if (destination.pathname !== click.currentPathname) return true;
  return destination.search !== "";
}
