// Cola pequeña para los DM de traducción automática (/dm-auto).
// Los DM se envían de uno en uno, con una pausa entre envíos, para no
// mandar decenas de mensajes a la vez si un canal se pone muy activo ni
// chocar con los límites de Discord. Esta cola es SOLO para los DM: la
// traducción dentro del canal sigue siendo inmediata y sin esperas (ver
// el test de rapidez, que excluye este archivo a propósito: el gap de la
// cola de DM es anti-spam intencional, no parte del flujo de traducción
// en el canal).

export function createDmQueue(sendFn, { gapMs = 1000, maxQueued = 50 } = {}) {
  const queue = [];
  let busy = false;
  let timer = null;
  const drainResolvers = [];

  function notifyDrain() {
    if (queue.length === 0 && !busy) {
      const resolvers = drainResolvers.splice(0);
      for (const r of resolvers) r();
    }
  }

  async function pump() {
    if (busy) return;
    const job = queue.shift();
    if (!job) {
      notifyDrain();
      return;
    }
    busy = true;
    try {
      await sendFn(job);
    } catch (err) {
      console.error('Error al enviar DM de traducción:', err?.message || err);
    }
    busy = false;
    if (queue.length > 0) {
      timer = setTimeout(pump, gapMs);
    } else {
      notifyDrain();
    }
  }

  return {
    // Encola un trabajo. Devuelve false si la cola está llena (el trabajo
    // se descarta; quien encola lo registra en el log).
    enqueue(job) {
      if (queue.length >= maxQueued) return false;
      queue.push(job);
      pump();
      return true;
    },
    size() {
      return queue.length + (busy ? 1 : 0);
    },
    // Promesa que se resuelve cuando la cola queda vacía.
    drain() {
      if (queue.length === 0 && !busy) return Promise.resolve();
      return new Promise((resolve) => drainResolvers.push(resolve));
    },
    stop() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      queue.length = 0;
      const resolvers = drainResolvers.splice(0);
      for (const r of resolvers) r();
    },
  };
}
