#!/usr/bin/env node
import ansi from 'ansi-escapes'
import {
  BASE_DIR,
  BROWSER_STORAGE_PATH,
  DATA_DEFAULT_DIR,
  DOWNLOADS_DEFAULT_DIR,
  FIRST_INIT_MESSAGE,
  PROVIDERS_DIR,
  WELCOME_MESSAGE
} from './const.ts'
import { Configuration } from './functions/configuration.ts';
import { Notify, NotifyType } from './functions/notify.ts';
import { versionChecker } from './utils.ts';
import { TerminalControl } from './functions/reader.ts';
import { stdout } from 'process';
import { main } from "./cli/menu.ts";
import { createPathIfNotExists } from './utils.ts';


try {
  await Promise.all(
    [
    createPathIfNotExists(BASE_DIR),
    createPathIfNotExists(DOWNLOADS_DEFAULT_DIR),
    createPathIfNotExists(DATA_DEFAULT_DIR),
    createPathIfNotExists(BROWSER_STORAGE_PATH),
    createPathIfNotExists(PROVIDERS_DIR),
  ]
)
}catch(e){
  if(e instanceof Error){
    Notify.pushError(e)
  }
}

if(process.argv.length > 2){
  const { CLI } = await import('./cli/commander.ts');
  const cmd = await CLI()
  const exitMode = await cmd.parseAsync()
  process.exit()
}
await TerminalControl.getWindowDimension()
const confInstance = await Configuration.getInstance()
if(confInstance.settings.reader_alternative_buffer){
  stdout.write(ansi.enterAlternativeScreen);
}
versionChecker()
const notify = Notify.getInstace()

if (confInstance.settings.tanko_isFirstRun) {
  notify.push({
    title: 'Welcome!',
    type: NotifyType.message,
    message: FIRST_INIT_MESSAGE
  })
  confInstance.settings.tanko_isFirstRun = false
}
process.on('SIGTERM', async ()=>{
  stdout.write(ansi.exitAlternativeScreen);
  await confInstance.conf_browser.close()
  await confInstance.store()
  process.exit()
})

stdout.write(WELCOME_MESSAGE);
await main()
stdout.write(ansi.exitAlternativeScreen);
await confInstance.conf_browser.close()
await confInstance.store()
process.exit()