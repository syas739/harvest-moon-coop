// DuckStation uses Pad1/Pad2. Repeated INI keys are alternative bindings.
function padDefaults() {
  const mappings = {
    Up: ['Keyboard/UpArrow', 'SDL-0/DPadUp', 'SDL-0/-LeftY'],
    Down: ['Keyboard/DownArrow', 'SDL-0/DPadDown', 'SDL-0/+LeftY'],
    Left: ['Keyboard/LeftArrow', 'SDL-0/DPadLeft', 'SDL-0/-LeftX'],
    Right: ['Keyboard/RightArrow', 'SDL-0/DPadRight', 'SDL-0/+LeftX'],
    Start: ['Keyboard/Enter', 'Keyboard/NumpadEnter', 'SDL-0/Start'],
    Select: ['Keyboard/Backspace', 'SDL-0/Back'],
    Cross: ['Keyboard/X', 'SDL-0/A'], Circle: ['Keyboard/D', 'SDL-0/B'],
    Square: ['Keyboard/A', 'SDL-0/X'], Triangle: ['Keyboard/W', 'SDL-0/Y'],
    L1: ['Keyboard/Q', 'SDL-0/LeftShoulder'], R1: ['Keyboard/E', 'SDL-0/RightShoulder'],
    L2: ['Keyboard/1', 'SDL-0/+LeftTrigger'], R2: ['Keyboard/3', 'SDL-0/+RightTrigger'],
    L3: ['SDL-0/LeftStick'], R3: ['SDL-0/RightStick']
  };
  return '[Pad1]\nType = AnalogController\n' + Object.entries(mappings).flatMap(([key, values]) => values.map(value => `${key} = ${value}`)).join('\n') + '\n\n[Pad2]\nType = None\n';
}
function migrateControls(text) {
  // Preserve a user's already-configured modern Pad1 profile.
  if (/^\[Pad1\]\s*$/m.test(text)) return text;
  const kept = text.replace(/^\[Controller[12]\][\s\S]*?(?=^\[|$(?![\s\S]))/gm, '').trimEnd();
  return kept + '\n\n' + padDefaults();
}
module.exports = { padDefaults, migrateControls };
