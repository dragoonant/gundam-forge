import { chooseAiAction, type AiDifficulty } from './decider.ts';
import type { Action, GameState } from '../engine/index.ts';

export interface AiWorkerRequest {
  reqId: number;
  state: GameState;
  difficulty: AiDifficulty;
}

export interface AiWorkerResponse {
  reqId: number;
  action: Action;
}

self.onmessage = (ev: MessageEvent<AiWorkerRequest>) => {
  const { reqId, state, difficulty } = ev.data;
  const action = chooseAiAction(state, difficulty);
  const resp: AiWorkerResponse = { reqId, action };
  self.postMessage(resp);
};
