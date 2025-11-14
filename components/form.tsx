import React, { useEffect, useState } from 'react';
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

const Form: React.FC<FormProps> = () => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    photo: '',
  });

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

  //used executeAsync but since I am running multiple queries I would prefer db.transaction which provides Atomicity that means All parts of a database operation succeed together, or none of them do.
  // const handleSubmit = async () => {
  //   try {
  //     // const check = await db.executeAsync(
  //     //   "SELECT name FROM sqlite_master WHERE type='table' AND name='users';",
  //     // );

  //     // if (check?.rows?.length === 0) {
  //     //   console.log('Table does not exists creating one');

  //     await db.executeAsync(
  //       `CREATE TABLE IF NOT EXISTS users (
  //     id INTEGER PRIMARY KEY AUTOINCREMENT,
  //     name TEXT,
  //     email TEXT,
  //     photo TEXT
  //   );
  // `,
  //     );

  //     await db.executeAsync(
  //       'INSERT INTO users (name, email, photo) VALUES (?,?,?)',
  //       [formData?.name, formData?.email, 'photo_placeholder'],
  //     );

  //     const result = await db.executeAsync('Select*from users');
  //     console.log('All users:', result);
  //   } catch (error) {
  //     console.log('error in handleSubmit', error);
  //   }
  // };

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

        localEntryId = insertResult.insertId;
        const result = await tx.executeAsync('Select*from users');
        console.log('All users 1:', result);
      });

      const InternetState = await NetInfo.fetch();

      if (InternetState?.isConnected) {
        const newRef = database().ref('/users').push();
        await newRef.set({
          name: formData?.name,
          email: formData?.email,
          photo: 'photo_placeholder',
        });

        await db.executeAsync('UPDATE users SET sync_status = 1 WHERE id = ?', [
          localEntryId,
        ]);
        const result = await db.executeAsync('select*from users');
        console.log('All users 2:', result);
      }
    } catch (error) {
      console.log('error in handleSubmit', error);
    }
  };

  // // useEffect to delete any table in case if we want
  // useEffect(() => {
  //   const dropTable = async () => {
  //     try {
  //       await db.executeAsync('DROP TABLE IF EXISTS users');
  //       console.log('Users table dropped');
  //     } catch (error) {
  //       console.log('Error dropping table:', error);
  //     }
  //   };

  //   dropTable();
  // }, []);

  useEffect(() => {
    const syncPendingUsers = async () => {
      try {
        const pendingUsers = await db.executeAsync(
          'Select * from users where sync_status = 0',
        );
        console.log('Pending offline users:', pendingUsers?.rows?._array);

        for (let user of pendingUsers?.rows?._array ?? []) {
          const newRef = database().ref('/users').push();
          await newRef.set({
            name: user?.name,
            email: user?.email,
            photo: user.photo,
          });

          await db.executeAsync('UPDATE users SET sync_status =1 where id=?', [
            user?.id,
          ]);
        }
      } catch (error) {
        console.log('Error in syncPendingUsers', error);
      }
    };
    const unsubscribe = NetInfo.addEventListener(state => {
      if (state?.isConnected) {
        syncPendingUsers();
      }
    });

    return () => unsubscribe(); // cleanup listener
  }, []);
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
