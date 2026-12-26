import { parseRoomCode } from '@chess/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Message } from '../../components/Message';
import { openRoom } from '../../online/open-room';
import { joinRoom } from '../../online/rooms-api';

/** Where an invitation link lands. */
export default function JoinFromLink() {
  const params = useLocalSearchParams<{ code: string }>();
  const code = parseRoomCode(params.code ?? '');
  const [error, setError] = useState<string | null>(null);

  const join = useCallback(async () => {
    setError(null);
    setError(code ? await openRoom((server, player) => joinRoom(server, player, code)) : 'This invitation link is incomplete.');
  }, [code]);

  useEffect(() => void join(), [join]);

  if (!error) return <Message title={`Joining room ${code}…`} busy />;
  return (
    <Message
      title="Couldn't join"
      detail={error}
      actions={[
        ['Try again', join],
        ['Back to online play', () => router.replace('/online')],
      ]}
    />
  );
}
