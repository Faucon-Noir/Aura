import { AuraEventType } from "./enum"

export type AuraCommonType = {
    type: AuraEventType,
    payload: any,
    timestamp: Date
}

export type AuraEvent = AuraCommonType & {}
export type AuraSseEvent = AuraCommonType & {
    id: string,
}
