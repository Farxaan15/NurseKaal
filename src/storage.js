import AsyncStorage from '@react-native-async-storage/async-storage';
const KEY='nursekaal.local.v1';
export const initial={profile:{id:'',name:'',hospital:'',lead:90,offset:180,codes:{}},shifts:{},imports:[]};
export async function load(){const raw=await AsyncStorage.getItem(KEY);return raw?JSON.parse(raw):initial;}
export async function save(data){await AsyncStorage.setItem(KEY,JSON.stringify(data));}
