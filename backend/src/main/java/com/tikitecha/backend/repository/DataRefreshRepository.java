package com.tikitecha.backend.repository;

import org.springframework.data.jpa.repository.JpaRepository;

import com.tikitecha.backend.model.DataRefresh;

public interface DataRefreshRepository extends JpaRepository<DataRefresh, Integer> {
}
