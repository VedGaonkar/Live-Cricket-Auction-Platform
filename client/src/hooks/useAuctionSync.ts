import { useEffect, useState } from 'react';
import { apiGet } from '../lib/api';
import { getSocket } from '../lib/socket';
import type { AuctionSnapshot } from '../types';

export function useAuctionSync() {
  const [snapshot, setSnapshot] = useState<AuctionSnapshot | null>(null);
  const [connected, setConnected] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const socket = getSocket();

    const loadInitial = async () => {
      try {
        const data = await apiGet<AuctionSnapshot>('/api/auction/state');
        if (active) {
          setSnapshot(data);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to connect to auction server');
        }
      }
    };

    void loadInitial();

    const onConnect = () => {
      if (!active) return;
      setConnected(true);
      setError(null);
      socket.emit('auction:request-sync');
    };

    const onDisconnect = () => {
      if (!active) return;
      setConnected(false);
    };

    const onSync = (data: AuctionSnapshot) => {
      if (!active) return;
      setSnapshot(data);
      setError(null);
    };

    setConnected(socket.connected);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('auction:sync', onSync);

    return () => {
      active = false;
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('auction:sync', onSync);
    };
  }, []);

  const requestSync = () => {
    getSocket().emit('auction:request-sync');
  };

  return { snapshot, connected, error, requestSync };
}
