// Mise en forme du chronomètre, pour tous les jeux.
export function duree(ms) {
  const s = Math.floor(ms / 1000); const h = Math.floor(s / 3600);
  const deux = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${deux(Math.floor(s / 60) % 60)}:${deux(s % 60)}` : `${Math.floor(s / 60)}:${deux(s % 60)}`;
}
