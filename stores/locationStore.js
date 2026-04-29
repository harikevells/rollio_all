import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'ADD_TASK_TEMP_V3'; // keep v3 key for backwards compatibility

let writeChain = Promise.resolve();

function log(...args) {
  const ENABLE = true;
  if (ENABLE) console.log('[locationStore]', ...args);
}

async function readRaw() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : { version: 0, blocks: [] };
    log('readRaw ->', parsed);
    return parsed;
  } catch (e) {
    console.warn('[locationStore] readRaw', e);
    return { version: 0, blocks: [] };
  }
}

/** NEW: wait until all pending writes complete (promise) */
export function waitForWrites() {
  return writeChain;
}

export async function getStore() {
  return await readRaw();
}

export async function getBlocks() {
  const raw = await readRaw();
  return Array.isArray(raw.blocks) ? raw.blocks.map(b => ({ ...b })) : [];
}

// Function to ensure the number of blocks matches the desired length (n)
export async function ensureBlocksLength(length = 1) {
  const op = async () => {
    const raw = await readRaw();
    // Ensure n is at least 1 and an integer
    const n = Math.max(1, parseInt(String(length) || '1', 10));
    const blocks = Array.isArray(raw.blocks) ? [...raw.blocks] : [];
    
    // EXTEND: Adds new empty blocks if the current length is less than n
    while (blocks.length < n) blocks.push({ lat: null, lng: null, radius: null });
    
    // TRUNCATE: Removes blocks from the end if the current length is GREATER than n
    if (blocks.length > n) blocks.splice(n);
    
    const next = { version: (raw.version || 0) + 1, blocks };
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
    log('ensureBlocksLength wrote ->', next);
    return next.blocks;
  };

  writeChain = writeChain.then(op, op);
  return writeChain;
}

// Function to set the location data for a specific block index
export async function setBlockAt(index, location) {
  const op = async () => {
    const raw = await readRaw();
    const blocks = Array.isArray(raw.blocks) ? [...raw.blocks] : [];
    
    // If index is out of bounds, grow the array (shouldn't happen with ensureBlocksLength)
    if (index >= blocks.length) {
      while (blocks.length <= index) blocks.push({ lat: null, lng: null, radius: null });
    }
    
    // Set the specific block data
    blocks[index] = {
      lat: location.lat ?? null,
      lng: location.lng ?? null,
      radius: location.radius ?? null,
    };
    
    const next = { version: (raw.version || 0) + 1, blocks };
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
    log('setBlockAt wrote -> idx', index, 'location', location, 'nextVersion', next.version);
    return next.blocks;
  };

  writeChain = writeChain.then(op, op);
  return writeChain;
}

export async function saveBlocks(blocks = []) {
  const op = async () => {
    const raw = await readRaw();
    const next = { version: (raw.version || 0) + 1, blocks: blocks.map(b => ({ lat: b?.lat ?? null, lng: b?.lng ?? null, radius: b?.radius ?? null })) };
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
    log('saveBlocks wrote ->', next);
    return next.blocks;
  };
  writeChain = writeChain.then(op, op);
  return writeChain;
}

export async function clearBlocks() {
  try {
    await AsyncStorage.removeItem(KEY);
    log('clearBlocks -> removed key');
    writeChain = Promise.resolve();
  } catch (e) {
    console.warn('[locationStore] clearBlocks', e);
  }
}
