import { LEVELS } from './sim/Rival.ts'
import type { Level } from './sim/Rival.ts'

const NS = 'nine-lives:'
const read = (key: string) => { try { return localStorage.getItem(NS + key) } catch { return null } }
const write = (key: string, value: string) => { try { localStorage.setItem(NS + key, value) } catch { /* Storage may be full or switched off. */ } }

/** Who's playing: the computer, friends taking turns on this device, or just you. */
export type Who = Level | 'friends' | 'alone'
export const PLAYERS: readonly Who[] = [...LEVELS, 'friends', 'alone']
export const readWho = (): Who => PLAYERS.find(l => l === read('who')) ?? 'easy'
export const saveWho = (who: Who) => write('who', who)
export const CROWDS = [2, 3, 4] as const
export const readCrowd = (): number => CROWDS.find(n => String(n) === read('friends')) ?? 2
export const saveCrowd = (n: number) => write('friends', String(n))
/** The most you've scored by yourself. */
export const readBest = () => Math.max(0, Math.min(162, Math.floor(Number(read('best'))) || 0))
export const saveBest = (n: number) => write('best', String(n))
export const readMuted = () => read('muted') === '1'
export const saveMuted = (muted: boolean) => write('muted', muted ? '1' : '0')
