#include "RKSaveGame.h"
#include "Kismet/GameplayStatics.h"
#include "RoadKing.h"

URKSaveGame* URKSaveGame::LoadOrCreate()
{
    const FString Slot = TEXT("RoadKingSave");
    if (UGameplayStatics::DoesSaveGameExist(Slot, 0))
    {
        if (URKSaveGame* Loaded = Cast<URKSaveGame>(UGameplayStatics::LoadGameFromSlot(Slot, 0)))
        {
            UE_LOG(LogRoadKing, Log, TEXT("Loaded save: money %.0f, day %d"), Loaded->Money, Loaded->Day);
            return Loaded;
        }
    }
    return Cast<URKSaveGame>(UGameplayStatics::CreateSaveGameObject(URKSaveGame::StaticClass()));
}

bool URKSaveGame::SaveToSlot(const FString& SlotName)
{
    return UGameplayStatics::SaveGameToSlot(this, SlotName, 0);
}
