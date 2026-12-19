import type { HistoryObject, HistoryObject2 } from "../types/types.ts";
import { HISTORY_PATH } from "../const.ts";
import { minmax, objectValidator } from "../utils.ts";
import { SqliteDB } from "../database/sqlite/sqlite.ts";
import fs from 'node:fs'

interface HistoryDataStruct {
    last_update: number,
    history: HistoryObject[]
}
export async function importHistoryJsonV2(path?: string) {
    const db = await SqliteDB.getInstance()
    try {
        const filePath = path || HISTORY_PATH
        if(filePath) {
            fs.accessSync(filePath, fs.constants.O_RDONLY)
            const stats = fs.statSync(filePath)
            if(!stats.isFile()){
                throw new Error("The provided path is not a valid file.")
            }
        }
        const buffer = fs.readFileSync( filePath, {encoding: 'utf-8'})
        const historyObject = <HistoryDataStruct> JSON.parse(buffer)
        const historyHeadTemplate = {
            "last_update": 1797640973586,
            "history": []
        }
        const historyBodyTemplate = {
            "chapters_length": 108,
            "chapterSrc": "1697c59b-d024-4f8b-9fd6-460ba3d485dd",
            "last_index": 0,
            "last_lang": "es-la",
            "server": "mangadex",
            "last_title": "Chapter 140",
            "mangaSrc": "0a4bdf95-dc11-4011-937e-7bdc4dd6e786",
            "mangaTitle": "Mayonaka Heart Tune",
            "time": 1797640973586
        }
        if (objectValidator(historyHeadTemplate, historyObject)) {
            for (const history of historyObject.history) {
                try {
                    if (objectValidator(historyBodyTemplate, history)) {
                        const object: HistoryObject2 = {
                            chapter_index: minmax(history.last_index),
                            chapter_title: history.last_title,
                            chapter_src: history.chapterSrc,
                            lang_iso: history.last_lang || 'en',
                            provider: history.server,
                            page_index: 0,
                            pages_read: 0,
                            read_progress: 0,
                            sort_order: "desc",
                            mangainfo: {
                                title: history.mangaTitle,
                                src: history.mangaSrc
                            }
                        }
                        db.insertOnHistory(object)
                    }
                } catch (err) {
                    if (err instanceof Error) {
                        console.error(err.message)
                    }
                }
                return true
            }
        }
    } catch (err) {
        if(err instanceof Error)
            console.error(err.message)
        return false
    }
}
