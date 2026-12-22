import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from "node:fs";

const isWindows = process.platform === "win32";

export type BoundedRegularFileRead =
  | { readonly kind: "missing" }
  | { readonly kind: "not-regular"; readonly detail: string }
  | { readonly kind: "too-large"; readonly bytes: number }
  | { readonly kind: "ok"; readonly bytes: Buffer };

/**
 * Reads a path that must be a regular file no larger than `ceiling`, through one
 * descriptor.
 *
 * A `statSync` size check is not a guard: it follows a final-component symlink,
 * and a FIFO reports size 0, so a FIFO passed the ceiling and then blocked the
 * whole-file read forever. `lstat` refuses a link, FIFO, device or directory
 * before anything is read, `O_NOFOLLOW | O_NONBLOCK` closes the swap after that
 * check, the descriptor's `dev`/`ino` must still match the `lstat` that passed
 * it (a regular file swapped in after the check is refused), and the
 * descriptor's own `fstat` is the size that is enforced.
 */
export function readBoundedRegularFile(
  path: string,
  ceiling: number,
): BoundedRegularFileRead {
  let linkStats;
  try {
    linkStats = lstatSync(path);
  } catch {
    return { kind: "missing" };
  }
  if (!linkStats.isFile()) {
    return {
      kind: "not-regular",
      detail: "path is not a regular file; a link, FIFO, device or directory is never read through",
    };
  }
  const fd = openSync(
    path,
    constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0),
  );
  try {
    // On Windows, O_NOFOLLOW is undefined (falls back to 0), so we need a
    // post-open realpath comparison to detect symlink substitution.
    // Compare the realpath of the path before and after opening.
    // If they differ, a symlink was swapped in between lstat and open.
    if (isWindows) {
      const pathRealpathAfterOpen = realpathSync(path);
      // We need to compare with the realpath before open. Since we can't easily
      // get it before (the path might not exist yet or might be a symlink),
      // we rely on the fact that lstat already verified it's a regular file.
      // The real check: if the path now resolves to a different location than
      // what lstat saw, we have a symlink swap. But since lstat follows symlinks
      // for the final component... actually lstat does NOT follow symlinks.
      // So the real check is: does the opened file (fd) have the same dev/ino as
      // what realpath resolves to?
      // For Windows, we do an additional check: get the realpath of the path
      // and verify the fd still points to the same file by comparing dev/ino
      // with the realpath's stat.
      try {
        const realpathStats = lstatSync(pathRealpathAfterOpen);
        const stats = fstatSync(fd);
        if (stats.dev !== realpathStats.dev || stats.ino !== realpathStats.ino) {
          return {
            kind: "not-regular",
            detail: "path resolved to a different file via symlink substitution",
          };
        }
      } catch {
        // If realpath or lstat fails, fall through to existing dev/ino check
      }
    }

    const stats = fstatSync(fd);
    if (!stats.isFile()) {
      return {
        kind: "not-regular",
        detail: "path changed to a non-regular file while it was being opened",
      };
    }
    if (stats.dev !== linkStats.dev || stats.ino !== linkStats.ino) {
      return {
        kind: "not-regular",
        detail: "path changed to a different file while it was being opened",
      };
    }
    if (stats.size > ceiling) return { kind: "too-large", bytes: stats.size };
    // Read exactly the size `fstat` reported. `readFileSync(fd)` reads to EOF, so
    // a file that grows between that check and the read would return more bytes
    // than the ceiling this function promises to enforce. A file that shrinks
    // yields a short buffer instead of throwing.
    const bytes = Buffer.allocUnsafe(stats.size);
    let read = 0;
    while (read < stats.size) {
      const chunk = readSync(fd, bytes, read, stats.size - read, read);
      if (chunk <= 0) break;
      read += chunk;
    }
    return { kind: "ok", bytes: read === stats.size ? bytes : bytes.subarray(0, read) };
  } finally {
    closeSync(fd);
  }
}
