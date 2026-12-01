import type { GameStatePort, ScreenSize } from '../application/ports'
import { guardedCall, type FailureHandler } from '../../shared/guarded-call'

const DRIVER_SEAT = -1
const NO_VEHICLE = 0
const UNKNOWN_BUILD = 0
const NO_PARACHUTE = -1
const COUNT_GETTING_IN_AS_IN_VEHICLE = true
const FALLBACK_RESOLUTION: ScreenSize = Object.freeze({ width: 1920, height: 1080 })

function speedWhenDriving(): number | null {
  const ped = PlayerPedId()
  const vehicle = GetVehiclePedIsIn(ped, false)
  if (vehicle === NO_VEHICLE) return null
  if (GetPedInVehicleSeat(vehicle, DRIVER_SEAT) !== ped) return null
  return GetEntitySpeed(vehicle)
}

function isOnFoot(): boolean {
  const ped = PlayerPedId()
  const inVehicle = IsPedInAnyVehicle(ped, COUNT_GETTING_IN_AS_IN_VEHICLE)
  const airborneOrInWater = IsPedSwimming(ped) || IsPedFalling(ped) || GetPedParachuteState(ped) !== NO_PARACHUTE
  const down = IsPedRagdoll(ped) || IsEntityDead(ped)
  return !inVehicle && !airborneOrInWater && !down
}

function isScreenDimension(value: number): boolean {
  return Number.isInteger(value) && value > 0
}

function readResolution(): ScreenSize {
  const [width, height] = GetActiveScreenResolution()
  if (!isScreenDimension(width) || !isScreenDimension(height)) return FALLBACK_RESOLUTION
  return { width, height }
}

export function createGameStatePort(onFailure: FailureHandler): GameStatePort {
  return {
    isPauseMenuActive: () => guardedCall(onFailure, 'game.isPauseMenuActive', () => IsPauseMenuActive(), false),
    isScreenFaded: () => guardedCall(onFailure, 'game.isScreenFaded', () => IsScreenFadedOut() || IsScreenFadingOut(), false),
    isNuiFocused: () => guardedCall(onFailure, 'game.isNuiFocused', () => IsNuiFocused(), false),
    drivenVehicleSpeed: () => guardedCall(onFailure, 'game.drivenVehicleSpeed', speedWhenDriving, null),
    isOnFoot: () => guardedCall(onFailure, 'game.isOnFoot', isOnFoot, false),
    gameBuild: () => guardedCall(onFailure, 'game.gameBuild', () => GetGameBuildNumber(), UNKNOWN_BUILD),
    resolution: () => guardedCall(onFailure, 'game.resolution', readResolution, FALLBACK_RESOLUTION),
  }
}
