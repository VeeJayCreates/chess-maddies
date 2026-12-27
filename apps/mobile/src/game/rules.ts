import { StandardGame } from '@chess/core';
import { MiniGame, miniLevelById, type MiniLevel } from '@chess/mini';
import { HINT_LEVEL, levelById, type EngineLevel } from '../engine/levels';
import type { Rules } from './computer-game';

export const STANDARD_RULES: Rules<EngineLevel> = {
  create: () => new StandardGame(),
  restore: (saved) => StandardGame.restore(saved),
  level: levelById,
  hintLevel: HINT_LEVEL,
};

export const MINI_RULES: Rules<MiniLevel> = {
  create: () => new MiniGame(),
  restore: (saved) => MiniGame.restore(saved),
  level: miniLevelById,
  hintLevel: miniLevelById(3),
};
