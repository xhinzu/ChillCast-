export type StreamConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'buffering'
  | 'live'
  | 'offline';

export interface StreamStateMachine {
  status: StreamConnectionStatus;
  stationUuid: string | null;
  retryCount: number;
  maxRetries: number;
  errorMessage: string | null;
}

export type StreamEvent =
  | { type: 'TUNE'; stationUuid: string }
  | { type: 'BUFFERING' }
  | { type: 'PLAYING' }
  | { type: 'ERROR'; message?: string }
  | { type: 'STOP' };

export function createInitialStreamState(maxRetries = 2): StreamStateMachine {
  return {
    status: 'idle',
    stationUuid: null,
    retryCount: 0,
    maxRetries,
    errorMessage: null,
  };
}

export function transitionStreamState(
  state: StreamStateMachine,
  event: StreamEvent
): StreamStateMachine {
  switch (event.type) {
    case 'TUNE':
      return {
        ...state,
        status: 'connecting',
        stationUuid: event.stationUuid,
        retryCount: 0,
        errorMessage: null,
      };
    case 'BUFFERING':
      if (state.status === 'idle') return state;
      return {
        ...state,
        status: 'buffering',
      };
    case 'PLAYING':
      if (state.status === 'idle') return state;
      return {
        ...state,
        status: 'live',
        retryCount: 0,
        errorMessage: null,
      };
    case 'ERROR': {
      if (state.status === 'idle') return state;
      const nextRetry = state.retryCount + 1;
      if (nextRetry <= state.maxRetries) {
        return {
          ...state,
          status: 'connecting',
          retryCount: nextRetry,
          errorMessage: event.message || null,
        };
      }
      return {
        ...state,
        status: 'offline',
        retryCount: nextRetry,
        errorMessage: event.message || 'Station unavailable',
      };
    }
    case 'STOP':
      return {
        ...state,
        status: 'idle',
        stationUuid: null,
        retryCount: 0,
        errorMessage: null,
      };
    default:
      return state;
  }
}

