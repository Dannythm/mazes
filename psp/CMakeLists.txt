cmake_minimum_required(VERSION 3.14)
project(MazeExplorerPSP VERSION 1.0.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

set(SOURCES
    src/main.cpp
    src/grid.cpp
    src/generator.cpp
    src/mechanics.cpp
    src/campaign.cpp
    src/audio.cpp
    src/renderer.cpp
    src/save.cpp
    src/ui_gfx.cpp
    src/embedded_assets.cpp
)

add_executable(${PROJECT_NAME} ${SOURCES})

target_include_directories(${PROJECT_NAME} PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/src)

find_package(SDL2 REQUIRED)
find_package(SDL2_ttf REQUIRED)

set(TTF_TARGET SDL2_ttf::SDL2_ttf)
if(TARGET SDL2_ttf::SDL2_ttf-static)
    set(TTF_TARGET SDL2_ttf::SDL2_ttf-static)
endif()

if(PSP)
    # PSPDEV / PSPSDK target -> outputs Release PRX EBOOT.PBP with XMB ICON0.PNG & PIC1.PNG!
    target_link_libraries(${PROJECT_NAME} PRIVATE
        SDL2::SDL2main
        ${TTF_TARGET}
        SDL2_image
        jpeg
        png
        bz2
        z
        SDL2::SDL2
        psppower
    )
    target_compile_options(${PROJECT_NAME} PRIVATE -O2 -Wall -Wextra -Wno-unused-parameter)

    create_pbp_file(
        TARGET ${PROJECT_NAME}
        ICON_PATH "${CMAKE_CURRENT_SOURCE_DIR}/assets/ICON0.PNG"
        BACKGROUND_PATH "${CMAKE_CURRENT_SOURCE_DIR}/assets/PIC1.PNG"
        PREVIEW_PATH "${CMAKE_CURRENT_SOURCE_DIR}/assets/PIC0.PNG"
        MUSIC_PATH "${CMAKE_CURRENT_SOURCE_DIR}/assets/SND0.AT3"
        TITLE "Maze Explorer"
        BUILD_PRX
    )
else()
    # Native Desktop SDL2 build
    find_package(SDL2_image REQUIRED)
    set(IMG_TARGET SDL2_image::SDL2_image)
    if(TARGET SDL2_image::SDL2_image-static)
        set(IMG_TARGET SDL2_image::SDL2_image-static)
    endif()
    target_link_libraries(${PROJECT_NAME} PRIVATE
        ${TTF_TARGET}
        ${IMG_TARGET}
        SDL2::SDL2
    )
    if(TARGET SDL2::SDL2main)
        target_link_libraries(${PROJECT_NAME} PRIVATE SDL2::SDL2main)
    endif()
    target_compile_options(${PROJECT_NAME} PRIVATE -O2 -Wall -Wextra -Wno-unused-parameter)
endif()
