import { sort as versionSort, clean as cleanVersionStr } from 'semver'
import fs from 'fs'
import path from 'path'
import { Notify } from '../../functions/notify.ts'
import EventEmitter from 'events'
import type { HistoryObject2, MangaInfo } from '../../types/types.ts'
import type {
    ReadHistoryObject,
    UserlistsTable,
    MangaInfoTable,
    ExtractFnType,
    DateTimeString
} from '../../types/database.ts'
import type { TrackerObject } from '../../trackers/local.ts'
import { createPathIfNotExists, getRuntimeEnvironment } from '../../utils.ts'
export type SupporRuntime = keyof typeof databaseMultiplexer
export type DatabaseRuntime = ExtractFnType<typeof databaseMultiplexer[SupporRuntime]>
export type BunDB = ExtractFnType<typeof databaseMultiplexer['Bun']>
export type NodeDB = ExtractFnType<typeof databaseMultiplexer['Node']>
export interface DbProvider {
    name: string,
    version: string,
    need_browser: boolean,
    module_path: string
}
import { SQLITE_DATABASE_PATH, DATA_DEFAULT_DIR } from '../../const.ts'

const databaseMultiplexer = {
    "Node": async () => {
        const { DatabaseSync } = await import('node:sqlite')
        const database = new DatabaseSync(SQLITE_DATABASE_PATH, {
          enableForeignKeyConstraints: true,
          enableDoubleQuotedStringLiterals: true,
        //  allowUnknownNamedParameters: true
        })
        return database
    },
    "Bun": async () =>{
        const { Database }=  await import('bun:sqlite')
        const database = new Database(SQLITE_DATABASE_PATH, {
            create: true
        })
        return  database
    },
} as const

type AsbtractBindEvents = {
    'load': [],
    'errload': [],
    'unsuported': []
}

const runtime = getRuntimeEnvironment()

export class AbstractBind extends EventEmitter<AsbtractBindEvents>{
    database!: DatabaseRuntime
    protected constructor() {
        super()
        const supportsRuntimes = Object.keys(databaseMultiplexer);
        if (!supportsRuntimes.includes(runtime)) {
            this.emit('unsuported')
            return
        }
        databaseMultiplexer[runtime as SupporRuntime]().then((db)=>{
            this.database = db
            this.emit('load')
        }).catch(() => {
            this.emit('errload')
        })
    }
    static async new(){
        return new Promise<AbstractBind>(async (resolve, reject) => {
            await createPathIfNotExists(DATA_DEFAULT_DIR)
            const instance = new AbstractBind()
            instance.on('load', ()=> resolve(instance))
            instance.on('errload', reject)
            instance.on('unsuported', reject)
        })
    }
    run(query: string){
        if(runtime === 'Bun'){
            const db = this.database as BunDB
            db.run(query)
        }else if(runtime === 'Node'){
            const db = this.database as NodeDB
            db.exec(query)
        }
    }
    prepare(query: string){
        return this.database.prepare(query)
    }
}

export class SqliteDB{
    private static instance: SqliteDB
    private database!: AbstractBind
    private constructor(database: AbstractBind){
        this.database = database
    }
    static async getInstance(){
        if(!this.instance){
            const db = await AbstractBind.new()
            this.instance = new SqliteDB(db)
            this.instance._init()
        }
        return this.instance
    }
    _init(){
      const masterTable = this.exists("sqlite_master", "type='table' AND name='read_history'")
      if (!masterTable.has || !this._getTableInfo('patches')) {
          try {
              const schemePath = new URL('./scheme.sql', import.meta.url)
              const schemeBuffer = fs.readFileSync(schemePath, 'utf-8')
              this.database.run(schemeBuffer)
          } catch (err) {
              if (err instanceof Error) {
                  Notify.pushError(err)
              }
          }
      }
        try {
            if (this._getTableInfo('patches')) {
                const patchesURL = new URL('./patches', import.meta.url)
                const patchesFs = fs.readdirSync(patchesURL)
                const dbPatchHistory = <{ version: string }[] | null>this.database
                    .prepare('SELECT version FROM patches')
                    .all() || []
                const dbInsertPatch = this.database.prepare('INSERT INTO patches (version) VALUES($DB_V)')
                const pendingPatches = versionSort(patchesFs.filter(p => {
                    return !dbPatchHistory.some(db => db.version === cleanVersionStr(p))
                }))
                for (let patch of pendingPatches) {
                    const queryBuff = fs.readFileSync(new URL(path.join('./patches', patch), import.meta.url), { encoding: 'utf-8' })
                    dbInsertPatch.run({ $DB_V: cleanVersionStr(patch)})
                    this.database.run(queryBuff)
                }
            } else {
                Notify.pushMessage(
                    'The database schema is from an earlier version or was not executed correctly; you can obtain the version corresponding to your current version from the project repository.',
                    'Database Init',
                    'error'
                )
            }
        }catch(e){
            if(e instanceof Error){
                Notify.pushMessage(e.message, 'Database Init', 'error')
            }
        }
    }
    _getTableInfo(tableName: string) {
      const statement = this.database
        .prepare("SELECT * FROM pragma_table_info($table)")
      const rs = statement.all({ $table: tableName }) as
        {
          cid: number,
          name: string,
          type: string,
          notnull: boolean,
          dflt_value: unknown,
          pk: boolean
      }[] | null
      return rs && rs.length === 0 || !rs ? null : rs
    }

    getReadHistory(order: 'asc' | 'desc' = 'desc') {
        const statement = this.database.prepare(`
        SELECT
            chapter_index,
            chapter_title,
            chapter_src,
            lang_iso,
            manga_provider,
            pages_read,
            page_index,
            sort_order,
            read_progress,
            datetime(read_at, 'localtime') as read_at,
            timediff('now', read_at) as time_diff,
            other.title AS manga_title,
            other.status AS manga_status,
            other.anilist_id AS manga_anilist_id,
            other.mal_id AS manga_mal_id,
            other.id AS manga_src
        FROM
            read_history AS this
            LEFT JOIN mangainfo AS other ON this.mangainfo_id = other.id
            ORDER BY (this.read_at) ${order === 'asc' ? 'asc' : 'desc'};
            `)
        return statement.all() as ReadHistoryObject[]
    }
    deleteFromHistory(chapterSrc: string){
        const statement = this.database.prepare(`DELETE FROM read_history WHERE chapter_src = $chapter_src`)
        return statement.run({$chapter_src: chapterSrc})
    }
    deleteAllHistory(){
        return this.database.run(`DELETE FROM read_history`)
    }
    getMangaInfoById(mangaId: string){
        const statement = this.database.prepare(`
            SELECT id, title, status, anilist_id, mal_id, provider, create_at FROM mangainfo WHERE id = $manga_id
        `)
        return statement.get({$manga_id: mangaId}) as MangaInfoTable | undefined
    }
    getUserLists(listId?: number){
        if(listId){
            const statement = this.database.prepare(`SELECT id, name, visibility, create_at FROM userlists WHERE id = $id;`)
            return statement.get({$id: listId}) as UserlistsTable
        }else{
            const statement = this.database.prepare(`SELECT id, name, visibility, create_at FROM userlists;`)
            return statement.all() as UserlistsTable[]
        }
    }
    getMangaInfo() {
        const statement = this.database.prepare(`
            SELECT id, title, status, anilist_id, mal_id, provider, create_at FROM mangainfo
        `)
        return statement.all() as MangaInfoTable[]
    }
    getUserListEntries(userListIdOrName: string | number){
        let constraint = typeof userListIdOrName === 'number' ?
        `this.userlist_id = ${userListIdOrName}` :
        `userlists.name = "${userListIdOrName}"`

        const statement = this.database.prepare(`
            SELECT
            this.id as entry_id,
            userlists.name as list_name,
            mangainfo.id as manga_id,
            title,
            status,
            anilist_id,
            mal_id,
            alias,
            reference_type,
            mangainfo.create_at,
            added_at
            from userlistlink as this
            LEFT JOIN userlists on this.userlist_id = userlists.id
            LEFT JOIN mangainfo on this.mangainfo_id = mangainfo.id
            where ${constraint}
        `)
        return statement.all() as {
            entry_id: number,
            title: string,
            list_name: string,
            manga_id: string,
            status: string
            anilist_id: number,
            mal_id: number,
            alias: string,
            reference_type: string,
            create_at: string,
            added_at: DateTimeString
        }[]
    }
    // getTimeTracks(){
    // }
    insertOnHistory(input: HistoryObject2){
        const exists = this.exists('read_history', `chapter_src = '${input.chapter_src}'`)
        const mangaInfoExists = this.exists('mangainfo', `id = '${input.mangainfo.src}'`)
        if(exists.has){
            this.updateFromHistory(input)
            return
        }
        if(!mangaInfoExists.has){
            this.insertOnMangaInfo(input.mangainfo, input.provider)
        }
        const statement = this.database.prepare(`
            INSERT INTO read_history
            (chapter_index, chapter_src, lang_iso, page_index, pages_read, read_progress, sort_order,chapter_title, manga_provider, mangainfo_id)
            VALUES
            ($chapter_index, $chapter_src, $lang_iso, $page_index, $pages_read, $read_progress, $sort_order,$chapter_title, $provider, $mangainfo_id)`)
        const results = statement.run({
            $chapter_index: input.chapter_index,
            $chapter_src: input.chapter_src,
            $lang_iso: input.lang_iso,
            $page_index: input.page_index,
            $pages_read: input.pages_read,
            $read_progress: input.read_progress,
            $sort_order: input.sort_order,
            $mangainfo_id: input.mangainfo.src,
            $chapter_title: input.chapter_title,
            $provider: input.provider
        })
        return results
    }
    insertOnMangaInfo(mangaInfo: MangaInfo, provider: string){
        const statement = this.database.prepare(`
            INSERT INTO mangainfo (id, title, status, anilist_id, mal_id, provider)
            VALUES ($manga_id, $title, $status, $anilist_id, $mal_id, $provider)
        `)
        return statement.run({
            $manga_id: mangaInfo.src,
            $title: mangaInfo.title,
            $status: 'reading',
            $anilist_id: mangaInfo.anilistId ?? null,
            $mal_id: null,
            $provider: provider
        })
    }
    deleteFromMangaInfo(mangaInfoId: string){
        const statement = this.database.prepare(`DELETE FROM mangainfo WHERE id = $manga_info_id`)
        return statement.run({$manga_info_id: mangaInfoId})
    }
    insertOnUserLists(name:string, visibility: 'public' | 'private'){
        const exists = this.exists('userlists', `name = '${name}'`)
        const getIdStatement = this.database.prepare(`SELECT id FROM userlists WHERE name = $userlist_name`)
        if(exists.has){
            return getIdStatement.get({$userlist_name: name}) as {id: number}
        }
        const statement = this.database.prepare(`
            INSERT INTO userlists (name, visibility) VALUES ($name, $visibility)
        `)
        statement.run({$name: name, $visibility: visibility})
        return getIdStatement.get({$userlist_name: name}) as {id: number}
    }
    // createTimeTrack(){

    // }
    updateUserList(data: UserlistsTable){
        const statement = this.database.prepare(`
        UPDATE userlists SET name = $name, visibility = $visibility WHERE id = $id
        `)
        return statement.run({
            $name: data.name,
            $visibility: data.visibility,
            $id: data.id
        })
    }
    insertOnSessionTracker(data: TrackerObject<{manga_id: string, pages_read: number}>[]){
        const query = [`
        INSERT INTO sessiontracker
        (date, start_time, end_time, enlapsed_time, pages_read_count, mangainfo_id)
        VALUES
        `]
        const values = data.map((e)=>{
            const date = `date((${e.startTime}/1000), 'unixepoch')`
            const startTime  = `time((${e.startTime}/1000), 'unixepoch')`
            const endTime  = `time((${e.endTime}/1000), 'unixepoch')`
            return `((${date}), (${startTime}), (${endTime}), ${e.enlapsedTime}, ${e.payload.pages_read}, '${e.payload.manga_id}')`
        })
        query.push(values.join(','),';')
        const statement = this.database.prepare(query.join(' '))
        return statement.run()
    }
    updateFromHistory(input: HistoryObject2) {
        const statement = this.database.prepare(`
            UPDATE read_history SET
            chapter_index= $chapter_index,
            lang_iso= $lang_iso,
            page_index= $page_index,
            pages_read= $pages_read,
            read_progress= $read_progress,
            sort_order= $sort_order,
            chapter_title= $chapter_title,
            manga_provider= $provider,
            read_at = CURRENT_TIMESTAMP
            WHERE chapter_src = $chapter_src AND mangainfo_id = $mangainfo_id`)
        const results = statement.run({
            $chapter_index: input.chapter_index,
            $chapter_src: input.chapter_src,
            $lang_iso: input.lang_iso,
            $page_index: input.page_index,
            $pages_read: input.pages_read,
            $read_progress: input.read_progress,
            $sort_order: input.sort_order,
            $mangainfo_id: input.mangainfo.src,
            $chapter_title: input.chapter_title,
            $provider: input.provider
        })
    }
    updateMangaInfo(mangainfoId: MangaInfoTable){
       // try{
            const statement = this.database.prepare(`
                UPDATE mangainfo 
                SET 
                title = $title,
                status = $status, 
                anilist_id = $anilist_id, 
                mal_id = $mal_id, 
                provider = $provider 
                WHERE id = $manga_info_id;
        `)
        const r = statement.run({
            $title: mangainfoId.title,
            $status: mangainfoId.status ?? 'reading',
            $anilist_id: mangainfoId.anilist_id ?? null,
            $mal_id: mangainfoId.mal_id ?? null,
            $manga_info_id: mangainfoId.id,
            $provider: mangainfoId.provider
        })
        return r
       /* }catch(e){
            console.log(e)
            if(e instanceof Error){
                Notify.pushError(e)
                Notify.pushMessage(JSON.stringify(mangainfoId, null, '\t'))
            }
        }*/
    }
    addToUserList(userListId: number, mangaInfoId: string, type: 'manga' | 'chapter' = 'manga', alias: string | null = null){
        const statement = this.database.prepare(`
            INSERT into userlistlink (userlist_id, mangainfo_id, alias, reference_type)
            VALUES ($userlist_id, $mangainfo_id, $alias, $reference_type)
        `)
        return statement.run({
            $userlist_id: userListId,
            $mangainfo_id: mangaInfoId,
            $alias: alias,
            $reference_type: type
        })
    }
    deleteFromUserList(userListId: number, mangaInfoId: string){
        const statement = this.database.prepare(`
            DELETE FROM userlistlink WHERE userlist_id = $userlist_id AND mangainfo_id = $mangainfo_id
        `)
        return statement.run({
            $userlist_id: userListId,
            $mangainfo_id: mangaInfoId
        })
    }
    deleteUserList(userListId: number){
        const statement = this.database.prepare(`
            DELETE FROM userlists WHERE id = $userlist_id
        `)
        return statement.run({
            $userlist_id: userListId
        })
    }
    exists(table: string, where: string){
        const existStatement = this.database.prepare(`SELECT EXISTS (SELECT 1 FROM ${table} WHERE ${where}) AS has`)
        return existStatement.get() as {has: 1 | 0}
    }
    getProviders(){
        const statement = this.database.prepare(`
            SELECT 
            name_ as name, 
            version_ as version, 
            need_browser,
            module_path
            FROM providers;`)
        return statement.all() as DbProvider[] | undefined
    }
    setProvider({name,version,need_browser,module_path}: DbProvider){
        let statement: ReturnType<typeof this.database.prepare>;
        if (this.exists('providers', `name_ = "${name}"`).has) {
            statement = this.database.prepare(`
                UPDATE providers
                    SET 
                    version_ = $version,
                    need_browser = $need_browser,
                    module_path = $module_path
                    WHERE 
                    name_ = $name
                    `)
        } else {
            statement = this.database.prepare(`
                INSERT INTO providers (name_, version_, need_browser, module_path)
                VALUES ($name, $version, $need_browser, $module_path);
                `)
        }
        //@ts-ignore
        statement.run({
            $name: name, 
            $version: version, 
            $need_browser: need_browser ? 1 : 0,
            $module_path: module_path
        })
    }
    deleteProvider(name: string){
        this.database.run(`DELETE FROM providers WHERE name_ = "${name}";`)
    }
    _dropDatabase(){

    }
    _closeConnection(){

    }
    _execQuery(){

    }
}
