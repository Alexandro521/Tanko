import  type { Page } from "playwright"
import type { keyof, string } from "zod"
import type { AvalibleLangs } from "./lang.js"
import type { Query } from "./anilist-schema.js"
import type { AltTitles } from "./mangadex/search.js"
import type { SharpInput } from "sharp"
import type { DateTimeString } from "./database.js"
import type { DownloadFormat } from "./enum.ts"


export interface ChapterPage  {
    src: string
    page_index: string
}

type Translations =
  | "es"
  | "en"
  | "fr"
  | "es-la"
  | "zh"
  | "pt-br"
  | "ja-ro"
  | "ko-ro"
  | "zh-ro"
  | "de"
  | "it"
  | "pt"
  | "ru"
  | "ar"
  | "ja"
  | "ko"
  | "zh-tw"
  | "hi"
  | "nl"
  | "tr"
  | "pl"
  | "sv"
  | "vi"
  | "th"
  | "id"
  | "el"
  | "he"
  | "uk"
  | "cs"
  | "ro"
  | "hu"
  | "da"
  | "fi"
  | "no"
  | "bg"
  | "ca"
  | "hr"
  | "sr"
  | "sk"
  | "sl"
  | "lt"
  | "lv"
  | "et"
  | "fa"
  | "ur"
  | "bn"
  | "ta"
  | "te"
  | "ml"
  | "sw"
  | "tl";


export interface Chapter {
    number: number
    translation_count: number
    volume?:number
    translations: {
        [key in Translations] ?: ChapterLanguage
    }
}

export type ServerName = "mangadex" | "leercapitulo" | "katana" | "mangapill"

export interface ChapterLanguage {
    title: string
    lang: Translations,
    id: string
}

export interface SearchResult {
name: string
type: string
status: string
cover_uri: string
uri: string
last_chapter_name: string
}
/**
 * @deprecated
 */
export interface HistoryObject {
  mangaTitle: string,
  mangaSrc: string,
  chapterSrc: string,
  server: ServerName,
  last_title: string,
  last_index: number,
  last_lang: Translations,
  chapters_length: number,
  time: number,
}

export interface MangaInfo {
  title: string,
  src: string,
  description?:string,
  lastUploadChapterSrc?: string,
  anilistId?: string | number | null
  altTitles?: AltTitles[] | string[],
  coverImage?: string  
}
export type TrackerNames = "anilist"
export interface LoginData {
    Viewer: {
        id: number,
        name: string
    }
}
export interface TrackerProps {
    isAuth: boolean,
    instance: TrackerIntegration,
    data?: LoginData
}

export type TrackerInterface = {
    [key in TrackerNames]: TrackerProps
}

export declare class MangaProvider{
    constructor(context: Page)
    readonly public customHeaders: Headers
    public name:ServerName
    search(query: string ) : Promise<MangaInfo[]>
    getMangaInfo(mangaSrc: string): Promise<MangaInfo>
    getChapterList(mangaSrc:string): Promise<Chapter[]>
    getChapterPages(chapterSrc: string): Promise<ChapterPage[]>
    getPopulars(): Promise<MangaInfo[]>
    getLastMangas(): Promise<MangaInfo[]>
}
interface TrackProps { 
    mediaId: number, 
    status: MediaListStatus, 
    progress: number,
    lastRead: number,
    progressVolume?: number, 
    repeat?: number 
}

export declare class TrackerIntegration {
    public trackerName: TrackerNames
    static getInstance(): TrackerIntegration
    loginTui(): Promise<void>
    track(props: TrackProps): Promise<boolean>
    auth(): Promise<LoginData | undefined>
    logout():Promise<void>
    getId(mangaInfo: MangaInfo):Promise<number | undefined>
}

export interface Settings {
    /* Application */
    tanko_isFirstRun: Boolean,
    cover_renderer: boolean
    /* Search */
    search_deepSearch: boolean,
    /* Manga Provider */
    provider: ProviderConfInterface,
    /* Language */
    languageISO: AvalibleLangs,
    preferedLanguageISO: Translations | 'any',
    /* Read History */
    history_active: boolean
    history_groupByManga:  boolean,
    history_filterByProvider: boolean,
    history_maxSize: number,
    /* Downloader */
    downloader_path : string,
    /* Image Loader */ 
    image_maxCacheByteLength: number,
    image_maxCacheLength: number,
    /* Terminal Reader */
    reader_alternative_buffer: boolean
    reader_forceAscii: boolean
    reader_forceImgProtocol: TermImgProtocolName
    reader_maxImagePreloading: number
    reader_enableImgPreloading: boolean
    reader_imgPreloadingStrategy: ImgPreloadingStrategy
    reader_imgFit: 'contain' | 'cover'
    reader_maxImgWidth: number
    reader_page_lifetime: number
    /* Tracker */
    track_share_rh_anilist: boolean
    track_read_history: boolean
    track_time_track: boolean
}

type ImgPreloadingStrategy = 'around' | 'fill' | 'forward'

export interface ProviderConfInterface {
    name: ServerName,
    need_browser: boolean
}

/**Downloader */
export interface DownloadProps {
    mangaTitle: string,
    chapterTitle: string,
    serverName: ServerName,
    pages: ChapterPage[],
    format: DownloadFormat
}
export interface FormatProps {
    path: string,
    pages: {url: string, index: number}[],
}

export interface  ImgBuffer {
    data: Buffer<ArrayBufferLike>;
    info: sharp.OutputInfo;
}

//?Terminal Interfaces
//window size
export interface WSZ{
    w_height: number,
    w_width: number,
    w_colums: number,
    w_rows: number,
    w_cellPxWidth: number,
    w_cellPxHeight: number,
    w_ratio: number,
    w_position_x: number,
    w_position_y: number
}

export interface IMGSZ {
    img_originalWidth: number,
    img_originalHeight: number,
    img_pixelWidth: number,
    img_pixelHeigth: number,
    img_cellsHeigth: number,
    img_cellsWidth: number,
    img_ratio: number,
}

export interface StructImgPosition{
    x: 'center' | 'left' | 'right' 
    y: 'center' | 'top' | 'bottom',
    padding?:{
        top?: number
        bottom?: number
        left?: number
        right?: number
    }
}
export interface StructImgPositionProtocol{
    x: number,
    y: number
}
type TermImgProtocolName = 'kitty' | 'ascii' | 'iterm2' | 'sixel' | 'default'

export interface TermImgProtocolInput{
    position: StructImgPositionProtocol,
    imgsz: IMGSZ,
    wsz: WSZ,
}

export type ObjectFit = 'cover' | 'contain'
export interface TankoTermImgInput{
    wsz: WSZ,
    position: StructImgPosition,
    forceProtocol: TermImgProtocolName
    forceAscii?: boolean,
    imageFit?: ObjectFit,
    maxImgWidth: number,
    scaleFactor: number
}

export type BitMapArray = ArrayBufferLike 
export type ImgBuffer = Buffer | Buffer<ArrayBufferLike >
export interface TankoTermImgOutput{
    position: StructImgPositionProtocol,
    encodedImg: string,
    base64?:string,
    imgsz: IMGSZ,
    wsz: WSZ
}
export interface LoadImageProps extends TankoTermImgInput{
    invalidateCache?: boolean,
    forceReload?: boolean,
    maxImagePreloading: number
    enableImgPreloading: boolean
    imgPreloadingStrategy: ImgPreloadingStrategy,
    scaleFactor: number
}
export interface HistoryObject2 {
    chapter_index: number,
    chapter_src: string,
    lang_iso: Translations,
    page_index: number,
    pages_read: number,
    read_progress: number,
    sort_order: 'asc' | 'desc',
    mangainfo: MangaInfo,
    provider: ServerName,
    chapter_title: string,
    dateTime?: number
}

export interface UserlistObject {
    entry_id: number,
    list_name: string,
    alias: string,
    reference_type: string,
    create_at: string,
    added_at: string,
    mangaInfo: MangaInfo
}