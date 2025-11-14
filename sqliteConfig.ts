import { open } from "react-native-nitro-sqlite";

const db = open ({name:"myDb.sqlite"})
console.log("checking if sqlite is working fine",db);


export default db;