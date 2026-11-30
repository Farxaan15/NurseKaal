import React from 'react';
import {Text, ActivityIndicator} from 'react-native';
import ConnectHome from '../ConnectHome';
import {Card, Button} from '../ui/components';
import {C, S} from '../ui/theme';

export default function TeamScreen({account, authReady, teamIdentity,
  rosterStorageLoaded, navigate, cloudCalendar, data, teamBackRef, scrollTeamTop, openGoogleSettings}) {
  if (account?.uid && !teamIdentity.ready) return <Card>
    <Text style={S.title}>NurseKaal Connect</Text>
    {teamIdentity.error ? <><Text style={S.muted}>Could not check your account. Your personal calendar is still available.</Text><Button title="Try again" onPress={teamIdentity.retry}/></> : <ActivityIndicator color={C.primary}/>}
  </Card>;
  return <ConnectHome key={account?.uid || 'signed-out'} account={account} authReady={authReady} profile={teamIdentity.profile} rosterStorageLoaded={rosterStorageLoaded} onOpenSettings={() => navigate('Settings')} onSignIn={openGoogleSettings} calendarSync={cloudCalendar} localShifts={data.shifts} teamBackRef={teamBackRef} onTeamNavigate={scrollTeamTop} onProfileLoaded={teamIdentity.onProfileLoaded}/>;
}
