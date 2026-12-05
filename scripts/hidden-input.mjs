// Keystrokes are never echoed, including password length. Requires a real terminal.
export function hiddenInput(label, input = process.stdin, output = process.stdout) {
  if (!input.isTTY || !input.setRawMode) throw Object.assign(Error(), { code: 'INTERACTIVE_TERMINAL_REQUIRED' });
  output.write(label);
  return new Promise((resolve, reject) => {
    let value = '';
    const wasRaw = input.isRaw;
    const finish = (error) => { input.removeListener('data', onData); input.setRawMode(Boolean(wasRaw)); input.pause(); output.write('\n'); if (error) { value=''; reject(error); } else resolve(value); };
    const onData = chunk => {
      for (const character of chunk.toString('utf8')) {
        if (character === '\u0003') return finish(Object.assign(Error(), { code: 'PROVISIONING_CANCELLED' }));
        if (character === '\r' || character === '\n') return finish();
        if (character === '\u007f' || character === '\b') value = Array.from(value).slice(0,-1).join('');
        else if (character >= ' ' && value.length < 129) value += character;
      }
    };
    input.setRawMode(true); input.resume(); input.on('data', onData);
  });
}
