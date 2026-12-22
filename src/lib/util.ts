import path from "node:path"
import fs from "node:fs/promises"
import { existsSync } from "node:fs"

export function setPropertyByPath(
    object: Record<string, any>,
    propertyPath: string,
    value: any,
) {
    const splitPath = propertyPath.split(path.sep)
    const lastProperty = splitPath.pop()!
    let context = object
    for (let i = 0; i < splitPath.length; i++) {
        const property = splitPath[i]
        if (!(property in context)) {
            context[property] = {}
        }
        context = context[property]
    }
    context[lastProperty] = value
}

export function getPropertyByPath(
    object: Record<string, any>,
    propertyPath: string,
) {
    const splitPath = propertyPath.split(path.sep)
    let context = object
    for (let i = 0; i < splitPath.length; i++) {
        const property = splitPath[i]
        context = context[property]
    }
    return context
}

export async function clearDirectory(path: string) {
    if (existsSync(path)) {
        await fs.rm(path, {
            recursive: true,
            force: true,
            maxRetries: 10, // sometimes files are temporarily locked
        })
    }
    await fs.mkdir(path)
}
