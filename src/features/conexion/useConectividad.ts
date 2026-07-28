import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';

export function useConectividad(): boolean {
  const [conectado, setConectado] = useState(true);
  useEffect(() => NetInfo.addEventListener((estado) => {
    setConectado(!!estado.isConnected && estado.isInternetReachable !== false);
  }), []);
  return conectado;
}
