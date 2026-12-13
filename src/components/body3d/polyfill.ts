// three.js's CommonJS build (which React Three Fiber's native build loads) calls
// process.emitWarning, a Node.js function that doesn't exist on phones. A harmless
// stand-in keeps it from crashing. Must be imported before anything that loads three.
const p = (globalThis as { process?: { emitWarning?: (...args: unknown[]) => void } }).process;
if (p && typeof p.emitWarning !== 'function') p.emitWarning = () => {};
