import React, { useState, useEffect } from 'react';

import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  Platform,
} from 'react-native';

import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';

import AsyncStorage from '@react-native-async-storage/async-storage';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const STORAGE_KEY = '@meus_remedios';

export default function App() {
  const [remedios, setRemedios] = useState([]);

  const [nome, setNome] = useState('');
  const [dosagem, setDosagem] = useState('');
  const [horario, setHorario] = useState('');
  const [frequencia, setFrequencia] = useState('8');
  const [antecedencia, setAntecedencia] = useState('0');

  useEffect(() => {
    iniciarApp();
  }, []);

  async function iniciarApp() {
    await registrarPermissoes();
    await criarCanalAndroid();
    await carregarRemedios();
  }

  async function registrarPermissoes() {
    try {
      if (!Device.isDevice && !Constants.isDevice) {
        return;
      }

      const { status: existingStatus } =
        await Notifications.getPermissionsAsync();

      let finalStatus = existingStatus;

      if (existingStatus !== 'granted') {
        const { status } =
          await Notifications.requestPermissionsAsync();

        finalStatus = status;
      }

      if (finalStatus !== 'granted') {
        Alert.alert(
          'Permissão negada',
          'Você não receberá notificações.'
        );
      }
    } catch (error) {
      console.log(error);
    }
  }

  async function criarCanalAndroid() {
    try {
      if (Platform.OS !== 'android') return;

      await Notifications.setNotificationChannelAsync(
        'lembretes-remedios',
        {
          name: 'Lembretes de Remédios',

          importance:
            Notifications.AndroidImportance.MAX,

          sound: true,

          vibrationPattern: [0, 500, 250, 500],

          enableVibrate: true,

          lockscreenVisibility:
            Notifications.AndroidNotificationVisibility
              .PUBLIC,
        }
      );
    } catch (error) {
      console.log(error);
    }
  }

  async function salvarRemedios(lista) {
    try {
      await AsyncStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(lista)
      );
    } catch (error) {
      console.log(error);
    }
  }

  async function carregarRemedios() {
    try {
      const dados =
        await AsyncStorage.getItem(STORAGE_KEY);

      if (dados) {
        setRemedios(JSON.parse(dados));
      }
    } catch (error) {
      console.log(error);
    }
  }

  function formatarHorario(texto) {
    const numeros = texto.replace(/\D/g, '');

    if (numeros.length <= 2) {
      setHorario(numeros);
    } else {
      setHorario(
        `${numeros.slice(0, 2)}:${numeros.slice(2, 4)}`
      );
    }
  }

  async function adicionarRemedio() {
    try {
      if (
        !nome ||
        !dosagem ||
        !horario ||
        horario.length !== 5
      ) {
        Alert.alert(
          'Erro',
          'Preencha todos os campos corretamente.'
        );
        return;
      }

      const [horas, minutos] = horario
        .split(':')
        .map(Number);

      if (
        isNaN(horas) ||
        isNaN(minutos) ||
        horas > 23 ||
        minutos > 59
      ) {
        Alert.alert('Erro', 'Horário inválido.');
        return;
      }

      const freq = parseInt(frequencia);
      const antecedenciaMin = parseInt(
        antecedencia || '0'
      );

      if (
        isNaN(freq) ||
        freq <= 0 ||
        freq > 24
      ) {
        Alert.alert(
          'Erro',
          'A frequência deve ser entre 1 e 24.'
        );
        return;
      }

      const idsNotificacoes = [];

      // LOOP DE REPETIÇÃO
      for (
        let h = horas;
        h < horas + 24;
        h += freq
      ) {
        const horaFinal = h % 24;

        // NOTIFICAÇÃO PRINCIPAL
        const idPrincipal =
          await Notifications.scheduleNotificationAsync(
            {
              content: {
                title: '🕒 Hora do remédio',
                body: `${nome} (${dosagem})`,

                sound: true,

                priority:
                  Notifications.AndroidNotificationPriority
                    .MAX,

                android: {
                  channelId:
                    'lembretes-remedios',
                },
              },

              trigger: {
                type:
                  Notifications
                    .SchedulableTriggerInputTypes
                    .DAILY,

                hour: horaFinal,
                minute: minutos,
              },
            }
          );

        idsNotificacoes.push(idPrincipal);

        // ALERTA ANTECIPADO
        if (antecedenciaMin > 0) {
          let minutoAntecipado =
            minutos - antecedenciaMin;

          let horaAntecipada = horaFinal;

          if (minutoAntecipado < 0) {
            minutoAntecipado += 60;
            horaAntecipada -= 1;

            if (horaAntecipada < 0) {
              horaAntecipada = 23;
            }
          }

          const idAntecipado =
            await Notifications.scheduleNotificationAsync(
              {
                content: {
                  title:
                    '⚠️ Próxima dose chegando',

                  body: `Faltam ${antecedenciaMin} minutos para ${nome}`,

                  sound: true,

                  android: {
                    channelId:
                      'lembretes-remedios',
                  },
                },

                trigger: {
                  type:
                    Notifications
                      .SchedulableTriggerInputTypes
                      .DAILY,

                  hour: horaAntecipada,
                  minute: minutoAntecipado,
                },
              }
            );

          idsNotificacoes.push(idAntecipado);
        }
      }

      const novoRemedio = {
        id: Date.now().toString(),

        nome,
        dosagem,
        horario,
        frequencia,
        antecedencia,

        idsNotificacoes,
      };

      const novaLista = [
        ...remedios,
        novoRemedio,
      ];

      setRemedios(novaLista);

      await salvarRemedios(novaLista);

      // LIMPA CAMPOS
      setNome('');
      setDosagem('');
      setHorario('');
      setFrequencia('8');
      setAntecedencia('0');

      Alert.alert(
        'Sucesso',
        'Lembretes criados com sucesso.'
      );
    } catch (error) {
      console.log(
        JSON.stringify(error, null, 2)
      );

      Alert.alert(
        'Erro',
        error?.message ||
          JSON.stringify(error)
      );
    }
  }

  async function removerRemedio(remedio) {
    Alert.alert(
      'Remover',
      `Deseja remover ${remedio.nome}?`,
      [
        {
          text: 'Cancelar',
          style: 'cancel',
        },

        {
          text: 'Remover',

          style: 'destructive',

          onPress: async () => {
            try {
              for (const id of remedio.idsNotificacoes) {
                await Notifications.cancelScheduledNotificationAsync(
                  id
                );
              }

              const novaLista = remedios.filter(
                item => item.id !== remedio.id
              );

              setRemedios(novaLista);

              await salvarRemedios(novaLista);

              Alert.alert(
                'Removido',
                'Lembrete apagado.'
              );
            } catch (error) {
              Alert.alert(
                'Erro',
                'Não foi possível remover.'
              );

              console.log(error);
            }
          },
        },
      ]
    );
  }

  async function mostrarNotificacoesAgendadas() {
    try {
      const notificacoes =
        await Notifications.getAllScheduledNotificationsAsync();

      console.log(
        JSON.stringify(
          notificacoes,
          null,
          2
        )
      );

      Alert.alert(
        'Notificações',
        `Existem ${notificacoes.length} notificações agendadas.`
      );
    } catch (error) {
      console.log(error);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.header}>
        MEUS REMÉDIOS
      </Text>

      <ScrollView
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.form}>
          <Text style={styles.label}>
            NOME DO REMÉDIO
          </Text>

          <TextInput
            style={styles.input}
            placeholder="Dipirona"
            value={nome}
            onChangeText={setNome}
          />

          <Text style={styles.label}>
            DOSAGEM
          </Text>

          <TextInput
            style={styles.input}
            placeholder="1 comprimido"
            value={dosagem}
            onChangeText={setDosagem}
          />

          <View style={styles.row}>
            <View
              style={{
                flex: 1,
                marginRight: 10,
              }}
            >
              <Text style={styles.label}>
                HORÁRIO
              </Text>

              <TextInput
                style={styles.input}
                placeholder="08:00"
                keyboardType="numeric"
                value={horario}
                onChangeText={
                  formatarHorario
                }
                maxLength={5}
              />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.label}>
                REPETIR A CADA (h)
              </Text>

              <TextInput
                style={styles.input}
                placeholder="8"
                keyboardType="number-pad"
                value={frequencia}
                onChangeText={
                  setFrequencia
                }
              />
            </View>
          </View>

          <Text style={styles.label}>
            ALERTA ANTES (MINUTOS)
          </Text>

          <TextInput
            style={styles.input}
            placeholder="10"
            keyboardType="number-pad"
            value={antecedencia}
            onChangeText={
              setAntecedencia
            }
          />

          <TouchableOpacity
            style={styles.button}
            onPress={adicionarRemedio}
          >
            <Text style={styles.buttonText}>
              ADICIONAR LEMBRETE
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.button,
              {
                marginTop: 10,
                backgroundColor: '#64748b',
              },
            ]}
            onPress={
              mostrarNotificacoesAgendadas
            }
          >
            <Text style={styles.buttonText}>
              VER NOTIFICAÇÕES
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.subHeader}>
          MEDICAMENTOS AGENDADOS
        </Text>

        {remedios.length === 0 ? (
          <Text style={styles.emptyText}>
            Nenhum remédio cadastrado.
          </Text>
        ) : (
          remedios.map(item => (
            <View
              key={item.id}
              style={styles.card}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>
                  {item.nome.toUpperCase()}
                </Text>

                <Text style={styles.cardText}>
                  {item.dosagem}
                </Text>

                <Text style={styles.cardText}>
                  Horário inicial:{' '}
                  {item.horario}
                </Text>

                <Text
                  style={styles.cardSubText}
                >
                  Frequência: a cada{' '}
                  {item.frequencia}h
                </Text>

                <Text
                  style={styles.cardSubText}
                >
                  Aviso:{' '}
                  {item.antecedencia} min antes
                </Text>
              </View>

              <TouchableOpacity
                style={
                  styles.deleteButton
                }
                onPress={() =>
                  removerRemedio(item)
                }
              >
                <Text
                  style={
                    styles.deleteButtonText
                  }
                >
                  ✕
                </Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,

    backgroundColor: '#f8fafc',

    paddingTop: 50,

    paddingHorizontal: 20,
  },

  header: {
    fontSize: 24,

    fontWeight: 'bold',

    textAlign: 'center',

    marginBottom: 20,

    color: '#111827',
  },

  subHeader: {
    fontSize: 18,

    fontWeight: 'bold',

    marginBottom: 15,

    color: '#111827',
  },

  form: {
    backgroundColor: '#fff',

    padding: 20,

    borderRadius: 12,

    marginBottom: 20,

    shadowColor: '#000',

    shadowOpacity: 0.08,

    shadowRadius: 5,

    shadowOffset: {
      width: 0,
      height: 2,
    },

    elevation: 3,
  },

  label: {
    fontSize: 12,

    fontWeight: 'bold',

    marginBottom: 5,

    color: '#475569',
  },

  input: {
    borderWidth: 1,

    borderColor: '#cbd5e1',

    borderRadius: 8,

    padding: 12,

    marginBottom: 15,

    backgroundColor: '#fff',

    color: '#111827',
  },

  row: {
    flexDirection: 'row',
  },

  button: {
    backgroundColor: '#0284c7',

    padding: 15,

    borderRadius: 8,

    alignItems: 'center',
  },

  buttonText: {
    color: '#fff',

    fontWeight: 'bold',

    fontSize: 15,
  },

  emptyText: {
    textAlign: 'center',

    color: '#64748b',

    marginTop: 20,
  },

  card: {
    backgroundColor: '#fff',

    padding: 15,

    borderRadius: 10,

    marginBottom: 12,

    flexDirection: 'row',

    justifyContent: 'space-between',

    alignItems: 'center',

    borderWidth: 1,

    borderColor: '#e2e8f0',
  },

  cardTitle: {
    fontSize: 16,

    fontWeight: 'bold',

    color: '#111827',

    marginBottom: 4,
  },

  cardText: {
    color: '#374151',

    marginBottom: 2,
  },

  cardSubText: {
    fontSize: 12,

    color: '#6b7280',
  },

  deleteButton: {
    backgroundColor: '#fee2e2',

    padding: 10,

    borderRadius: 8,

    marginLeft: 10,
  },

  deleteButtonText: {
    color: '#ef4444',

    fontWeight: 'bold',

    fontSize: 16,
  },
});