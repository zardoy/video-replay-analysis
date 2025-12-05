// Generate color hash from string
export function hashStringToColor(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }

  const hue = hash % 360;
  return `hsl(${hue}, 70%, 50%)`;
}

// Parse labels string to array
export function parseLabels(labels: string): string[] {
  try {
    return JSON.parse(labels);
  } catch {
    return labels.split(',').map(l => l.trim()).filter(Boolean);
  }
}

// Format labels array to string
export function formatLabels(labels: string[]): string {
  return JSON.stringify(labels);
}

