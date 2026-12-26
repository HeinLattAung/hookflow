const TOKEN = /"(?:[^"\\]|\\.)*"|[{}[\],:]|[^\s{}[\],:"]+/g;

/**
 * Indents JSON text without parsing it: JSON.parse would show the number
 * 12345678901234567890 as 12345678901234567000.
 */
export function formatJson(json: string): string {
  const tokens = json.match(TOKEN) ?? [];
  let output = '';
  let depth = 0;
  const newLine = () => '\n' + '  '.repeat(depth);
  tokens.forEach((token, index) => {
    const previous = tokens[index - 1];
    const isEmpty = previous === '{' || previous === '[';
    if (token === '}' || token === ']') {
      depth--;
      output += (isEmpty ? '' : newLine()) + token;
      return;
    }
    if (isEmpty) output += newLine();
    output += token;
    if (token === '{' || token === '[') depth++;
    else if (token === ',') output += newLine();
    else if (token === ':') output += ' ';
  });
  return output;
}

/** Splits the API's event answer, whose last field is the exact data. */
export function splitEvent<T>(text: string): { event: T; data: string } {
  const marker = ',"data":';
  const at = text.indexOf(marker);
  return {
    event: JSON.parse(`${text.slice(0, at)}}`) as T,
    data: text.slice(at + marker.length, -1),
  };
}
