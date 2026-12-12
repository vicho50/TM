import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/app/providers/queryKeys';
import type { FriendLists } from '@/domain/types';
import { useSessionUserId } from '@/features/auth/useSessionUserId';
import { api } from '@/services/api';

/** Amigos y solicitudes del usuario de la sesión (spec 026, RF-7). Se piden al montar. */
export function useFriends() {
  const userId = useSessionUserId();
  return useQuery({
    queryKey: queryKeys.friends(userId),
    queryFn: () => api.friends.list(),
    enabled: userId !== null,
    staleTime: 0,
  });
}

/** Una acción de amistad a la vez; la respuesta trae las listas ya actualizadas. */
export function useFriendAction() {
  const queryClient = useQueryClient();
  const userId = useSessionUserId();
  return useMutation({
    mutationFn: (action: () => Promise<FriendLists>) => action(),
    onSuccess: (lists) => {
      queryClient.setQueryData(queryKeys.friends(userId), lists);
      // La amistad decide qué estadísticas se ven (RF-11).
      void queryClient.invalidateQueries({ queryKey: queryKeys.allPlayers(userId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.allMatches(userId) });
    },
    // La solicitud pudo cambiar en otra pestaña: se vuelve a leer.
    onError: () => void queryClient.invalidateQueries({ queryKey: queryKeys.friends(userId) }),
  });
}
