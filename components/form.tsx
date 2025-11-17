import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import db from '../sqliteConfig';
import NetInfo from '@react-native-community/netinfo';
import firebase from '@react-native-firebase/app';
import database from '@react-native-firebase/database';

interface FormProps {}

// This function ensures the sync function is only called once after a specified delay,
// preventing multiple calls from rapid NetInfo events.
const debounce = (func: Function, delay: number) => {
  let timeoutId: ReturnType<typeof setTimeout> | null;
  return () => {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    timeoutId = setTimeout(() => {
      // The original function is called without arguments
      func();
    }, delay);
  };
};

const Form: React.FC<FormProps> = () => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    photo: '',
  });

  // 🛠️ FIX 1: Use useRef for a persistent, non-rendering-triggering lock
  const isSyncingRef = useRef(false);

  //first task create a table, will not run if table is already ther
  useEffect(() => {
    db.executeAsync(
      `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        email TEXT,
        photo TEXT,
        sync_status INTEGER DEFAULT 0
      );`,
    )
      .then(table => console.log('Table ready', table))
      .catch(err => console.log('Table error:', err));
  }, []);

  const handleChange = (key: string, value: string) => {
    setFormData(prev => ({ ...prev, [key]: value }));
  };

  //this it the main function that runs when user submits the data of the form

  const handleSubmit = async () => {
    let localEntryId;
    try {
      await db.transaction(async tx => {
        await tx.executeAsync(
          `CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT,
            email TEXT,
            photo TEXT,
            sync_status INTEGER DEFAULT 0
          );
        `,
        );

        const insertResult = await tx.executeAsync(
          'INSERT INTO users (name, email, photo, sync_status) VALUES (?,?,?,?)',
          [formData?.name, formData?.email, 'photo_placeholder', 0],
        );

        /* insertResult contains {
           insertId: number,   // The auto-generated ID of the inserted row
           rowsAffected: number, 
           rows: []            // Always empty for INSERT
}
 */
        localEntryId = insertResult.insertId;
      });

      const InternetState = await NetInfo.fetch();

      if (InternetState?.isConnected) {
        const query = database()
          .ref('/users')
          .orderByChild('userSystemID')
          .equalTo(Number(localEntryId) ?? -1);

        const snapshot = await query.once('value');

        if (snapshot.exists()) {
          console.log(
            `User with userSystemID=${localEntryId} already exists. Skipping push.`,
          );
        } else {
          const newRef = database().ref('/users').push();
          await newRef.set({
            userSystemID: localEntryId,
            name: formData.name,
            email: formData.email,
            photo: 'photo_placeholder',
          });

          await db.executeAsync(
            'UPDATE users SET sync_status = 1 WHERE id = ?',
            [localEntryId],
          );
        }
      }
    } catch (error) {
      console.log('error in handleSubmit', error);
    }
  };

  useEffect(() => {
    const syncPendingUsers = async () => {
      if (isSyncingRef.current) return;
      isSyncingRef.current = true;

      try {
        const pendingUsers = await db.executeAsync(
          'Select * from users where sync_status = 0',
        );

        for (let user of pendingUsers?.rows?._array ?? []) {
          const query = database()
            .ref('/users')
            .orderByChild('userSystemID')
            .equalTo(Number(user?.id));

          const snapshot = await query.once('value');

          if (!snapshot.exists()) {
            const newRef = database().ref('/users').push();
            await newRef.set({
              userSystemID: user?.id,
              name: user?.name,
              email: user?.email,
              photo: user?.photo,
            });
          }

          // Important: Update status only AFTER successful Firebase check/push
          await db.executeAsync(
            'UPDATE users SET sync_status = 1 WHERE id = ?',
            [user?.id],
          );
        }
      } catch (error) {
        console.log('Error in syncPendingUsers', error);
      } finally {
        isSyncingRef.current = false;
      }
    };

    // Debounce the sync call to prevent parallel execution from rapid NetInfo events
    const debouncedSync = debounce(syncPendingUsers, 500);

    const unsubscribe = NetInfo.addEventListener(state => {
      if (state?.isConnected) {
        debouncedSync();
      }
    });

    return () => {
      unsubscribe();
    };
  }, []); // Empty dependency array ensures it runs only on mount

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.formBox}>
        <Text style={styles.title}>Please fill out the form below:</Text>
        <TextInput
          placeholder="name"
          value={formData?.name}
          onChangeText={text => handleChange('name', text)}
          style={styles.title}
        />
        <TextInput
          placeholder="email"
          value={formData?.email}
          onChangeText={text => handleChange('email', text)}
          style={styles.title}
        />

        <TouchableOpacity style={styles.button} onPress={handleSubmit}>
          <Text style={styles.buttonText}>Submit</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A192F', // dark navy background
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  formBox: {
    width: '100%',
    backgroundColor: '#112240', // slightly lighter blue
    borderRadius: 12,
    padding: 25,
    shadowColor: 'white',
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 8,
  },
  title: {
    fontSize: 20,
    color: 'white',
    textAlign: 'center',
    marginBottom: 25,
    fontWeight: 'bold',
  },
  input: {
    backgroundColor: 'white', // darker to contrast with box
    borderRadius: 8,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 16,
    color: '#E6F1FF', // white text
    marginBottom: 18,
    borderWidth: 1.5,
    borderColor: '#FFFFFF', // bright white border
  },
  button: {
    backgroundColor: 'white',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    shadowColor: 'white',
    shadowOpacity: 0.5,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 5,
  },
  buttonText: {
    color: 'black',
    fontSize: 18,
    fontWeight: 'bold',
  },
});

export default Form;
